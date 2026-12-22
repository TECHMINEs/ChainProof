import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { logAudit } from '@/lib/audit/logger';
import { checkMayAccept } from '@/lib/transfers/acceptance';
import { signTransferSchema, verifyTransferSignature } from '@/lib/transfers/verifySignature';
import type { SignerIdentity, TransferSignatureRecord } from '@chainproof/types';

class AlreadyProcessedError extends Error {}

const identity = (user: { id: string; employeeId: string; name: string }): SignerIdentity => ({
  userId: user.id,
  employeeId: user.employeeId,
  name: user.name,
});

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = signTransferSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'A valid passkey or wallet signature is required', details: parsed.error.issues }, { status: 400 });
    }

    const transfer = await prisma.transfer.findUnique({
      where: { id: params.id },
      include: { evidence: true, toUser: { select: { id: true, employeeId: true, name: true } } }
    });
    if (!transfer) return NextResponse.json({ error: 'Transfer not found' }, { status: 404 });

    // Read the signer from the database: the session may predate a role change or a newly linked wallet.
    const signer = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, employeeId: true, name: true, role: true, isActive: true, walletAddress: true }
    });

    const access = checkMayAccept(transfer, signer);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });

    const { onBehalf, signer: acceptingUser } = access;
    const { reason } = parsed.data;
    if (onBehalf && !reason) {
      return NextResponse.json({ error: 'A reason is required to accept on behalf of the receiving officer' }, { status: 400 });
    }

    const verification = await verifyTransferSignature(params.id, acceptingUser, parsed.data);
    if (!verification.valid) {
      return NextResponse.json({ error: verification.error }, { status: verification.status });
    }

    const signedAt = new Date();
    const signedBy = identity(acceptingUser);
    const onBehalfOf = onBehalf ? identity(transfer.toUser) : undefined;
    const signatureRecord: TransferSignatureRecord = {
      ...verification.proof,
      version: 1,
      transferId: params.id,
      signedBy,
      ...(onBehalfOf ? { onBehalfOf, reason } : {}),
      verifiedAt: signedAt.toISOString(),
    };

    const ipAddress = request.headers.get('x-forwarded-for') ?? undefined;
    const userAgent = request.headers.get('user-agent') ?? undefined;

    const acceptedBy = onBehalfOf
      ? ` by administrator ${signedBy.name} on behalf of ${onBehalfOf.name}. Reason: ${reason}`
      : '';

    let updated = await prisma.$transaction(async (tx) => {
      // Conditional on PENDING, so two simultaneous requests cannot both process the transfer
      const { count } = await tx.transfer.updateMany({
        where: { id: params.id, status: 'PENDING' },
        data: { status: 'COMPLETED', toSignature: JSON.stringify(signatureRecord), toSignedAt: signedAt }
      });
      if (count !== 1) throw new AlreadyProcessedError();

      await tx.evidence.update({
        where: { id: transfer.evidenceId },
        data: { status: 'STORED', transferCount: { increment: 1 } }
      });

      await tx.notification.create({
        data: {
          userId: transfer.fromUserId,
          type: 'TRANSFER_COMPLETED',
          title: 'Transfer Accepted',
          message: `Your transfer for evidence ${transfer.evidence.evidenceNumber} has been accepted${acceptedBy}.`,
          metadata: { transferId: params.id }
        }
      });

      // Written in the same transaction: a custody change is never stored without its audit entry
      await tx.auditLog.create({
        data: {
          userId: signedBy.userId,
          action: onBehalfOf ? 'TRANSFER_SIGNED_ON_BEHALF' : 'TRANSFER_SIGNED',
          entityType: 'Transfer',
          entityId: params.id,
          details: {
            evidenceId: transfer.evidenceId,
            signatureType: verification.proof.signatureType,
            signedBy: { ...signedBy },
            ...(onBehalfOf ? { onBehalfOf: { ...onBehalfOf }, reason } : {}),
          },
          ipAddress,
          userAgent,
          severity: 'HIGH',
          flagged: Boolean(onBehalfOf),
        }
      });

      return tx.transfer.findUniqueOrThrow({ where: { id: params.id } });
    });

    try {
      const { contractClient, signerAvailable } = await import('@/lib/blockchain/contractClient');
      const contractAddress = process.env.CHAIN_OF_CUSTODY_CONTRACT_ADDRESS;

      if (signerAvailable && contractAddress && contractAddress !== '0x0000000000000000000000000000000000000000') {
        const { ethers } = await import('ethers');

        // 1. Ensure evidence is registered on chain
        try {
          const evidenceRecord = await contractClient.evidenceRecords(transfer.evidence.evidenceNumber);
          if (!evidenceRecord.exists) {
            const regTx = await contractClient.registerEvidence(
              transfer.evidence.evidenceNumber,
              transfer.evidence.sha256Hash || ethers.keccak256(ethers.toUtf8Bytes(transfer.evidence.evidenceNumber))
            );
            await regTx.wait();
          }
        } catch (regErr) {
          console.warn('Evidence on-chain registration check/action note:', regErr);
        }

        // 2. Fetch receiving officer's wallet address
        const toOfficerUser = await prisma.user.findUnique({ where: { id: transfer.toUserId } });
        const toOfficerAddress = (toOfficerUser?.walletAddress && ethers.isAddress(toOfficerUser.walletAddress))
          ? toOfficerUser.walletAddress
          : ethers.ZeroAddress;

        const locationStr = transfer.address || 'Forensic Custody Facility';
        const combinedHash = transfer.combinedDataHash || ethers.keccak256(ethers.toUtf8Bytes(transfer.id));

        // 3. Record transfer on Polygon smart contract
        const tx = await contractClient.recordTransfer(
          transfer.id,
          transfer.evidence.evidenceNumber,
          combinedHash,
          locationStr,
          toOfficerAddress,
          Boolean(transfer.zkVerified)
        );
        const receipt = await tx.wait();

        // 4. Persist on-chain receipt
        updated = await prisma.transfer.update({
          where: { id: params.id },
          data: {
            blockchainTxHash: receipt.hash,
            blockchainBlockNumber: receipt.blockNumber,
            syncedToChainAt: new Date(),
          }
        });

        await logAudit({
          userId: signedBy.userId,
          action: 'TRANSFER_SYNCED_CHAIN',
          entityType: 'Transfer',
          entityId: params.id,
          details: { txHash: receipt.hash, blockNumber: receipt.blockNumber },
          ipAddress,
          userAgent,
          severity: 'MEDIUM',
        });
      }
    } catch (chainErr) {
      console.warn('Polygon blockchain recordTransfer skipped or failed:', chainErr);
    }

    try {
      const sender = await prisma.user.findUnique({ where: { id: transfer.fromUserId } });
      if (sender) {
        const { sendEmail } = await import('@/lib/notifications/emailService');
        await sendEmail(
          sender.email,
          'Custody Transfer Completed',
          `<p>Your custody transfer for evidence <strong>${transfer.evidence.evidenceNumber}</strong> has been accepted${onBehalfOf ? ' by an administrator on behalf of the receiving officer' : ''} and completed.</p>`
        );

        if (sender.phone) {
          const { sendSms } = await import('@/lib/notifications/smsService');
          await sendSms(
            sender.phone,
            `ChainProof Alert: Custody transfer for evidence ${transfer.evidence.evidenceNumber} has been completed${onBehalfOf ? ' by an administrator on behalf of the receiving officer' : ''}.`
          );
        }
      }
    } catch (e) {
      console.warn('Notification delivery note:', e);
    }

    return NextResponse.json({ data: updated });
  } catch (error) {
    if (error instanceof AlreadyProcessedError) {
      return NextResponse.json({ error: 'Transfer already processed' }, { status: 409 });
    }
    console.error('Transfer sign error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
