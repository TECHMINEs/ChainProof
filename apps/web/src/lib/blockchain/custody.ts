import { ethers } from 'ethers';
import type { Evidence, Transfer } from '@prisma/client';
import prisma from '@/lib/prisma';
import { logAudit } from '@/lib/audit/logger';
import { contractClient, sendTransaction } from './contractClient';

interface Actor {
  userId: string;
  ipAddress?: string;
  userAgent?: string;
}

/**
 * Registers an exhibit on chain unless it is already there, and saves the outcome on the exhibit.
 * If the chain holds a different hash for it, the exhibit is marked FAILED and left as it is.
 */
export async function registerEvidenceOnChain(evidence: Evidence): Promise<Evidence> {
  const hash = evidence.sha256Hash || ethers.keccak256(ethers.toUtf8Bytes(evidence.evidenceNumber));
  const record = await contractClient.evidenceRecords(evidence.evidenceNumber);

  if (record.exists) {
    const chainSyncStatus = record.metadataHash === hash ? 'SYNCED' : 'FAILED';
    if (chainSyncStatus === evidence.chainSyncStatus) return evidence;
    return prisma.evidence.update({ where: { id: evidence.id }, data: { chainSyncStatus } });
  }

  const receipt = await sendTransaction('registerEvidence', evidence.evidenceNumber, hash);
  return prisma.evidence.update({
    where: { id: evidence.id },
    data: { blockchainTxHash: receipt.hash, blockchainBlockNumber: receipt.blockNumber, chainSyncStatus: 'SYNCED' },
  });
}

/** Records a completed transfer on chain, registering its exhibit first, and saves the receipt. */
export async function recordTransferOnChain(transfer: Transfer & { evidence: Evidence }, actor: Actor): Promise<Transfer> {
  await registerEvidenceOnChain(transfer.evidence);

  const receiver = await prisma.user.findUnique({ where: { id: transfer.toUserId }, select: { walletAddress: true } });
  const receiverAddress = receiver?.walletAddress && ethers.isAddress(receiver.walletAddress)
    ? receiver.walletAddress
    : ethers.ZeroAddress;

  const receipt = await sendTransaction(
    'recordTransfer',
    transfer.id,
    transfer.evidence.evidenceNumber,
    transfer.combinedDataHash || ethers.keccak256(ethers.toUtf8Bytes(transfer.id)),
    transfer.address || 'Forensic Custody Facility',
    receiverAddress,
    transfer.zkVerified
  );

  const updated = await prisma.transfer.update({
    where: { id: transfer.id },
    data: { blockchainTxHash: receipt.hash, blockchainBlockNumber: receipt.blockNumber, syncedToChainAt: new Date() },
  });

  await logAudit({
    ...actor,
    action: 'TRANSFER_SYNCED_CHAIN',
    entityType: 'Transfer',
    entityId: transfer.id,
    details: { txHash: receipt.hash, blockNumber: receipt.blockNumber },
    severity: 'MEDIUM',
  });
  return updated;
}
