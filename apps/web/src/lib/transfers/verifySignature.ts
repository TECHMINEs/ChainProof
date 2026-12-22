import { verifyAuthenticationResponse } from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import { ethers } from 'ethers';
import { z } from 'zod';
import type { SignatureProof } from '@chainproof/types';
import prisma from '@/lib/prisma';
import redis from '@/lib/redis/client';
import { EXPECTED_ORIGIN, RP_ID, toWebAuthnCredential } from '@/lib/auth/webauthn';
import { transferSignMessage } from './message';

const base64url = z.string().regex(/^[A-Za-z0-9_-]+$/);
const reason = z.string().trim().max(500).optional();

export const signTransferSchema = z.discriminatedUnion('signatureType', [
  z.object({
    signatureType: z.literal('passkey'),
    authResponse: z.object({
      id: base64url,
      rawId: base64url,
      type: z.literal('public-key'),
      response: z.object({
        authenticatorData: base64url,
        clientDataJSON: base64url,
        signature: base64url,
        userHandle: z.string().optional(),
      }),
    }),
    reason,
  }),
  z.object({
    signatureType: z.literal('wallet'),
    signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/),
    reason,
  }),
]);

type SignedBody = z.infer<typeof signTransferSchema>;
type PasskeyBody = Extract<SignedBody, { signatureType: 'passkey' }>;

interface Signer {
  id: string;
  walletAddress: string | null;
}

type Verification = { valid: true; proof: SignatureProof } | { valid: false; error: string; status: number };

const reject = (error: string, status = 401): Verification => ({ valid: false, error, status });

/** Bound to the person as well as the transfer, so nobody can use or replace another user's challenge. */
export const transferChallengeKey = (transferId: string, userId: string) => `transfer_challenge:${transferId}:${userId}`;

/**
 * Checks that `signer` really signed this transfer. Only a positive result from the cryptographic
 * check is valid: anything malformed, unknown or impossible to check is rejected.
 */
export async function verifyTransferSignature(transferId: string, signer: Signer, body: SignedBody): Promise<Verification> {
  return body.signatureType === 'passkey'
    ? verifyPasskey(transferId, signer, body.authResponse)
    : verifyWallet(transferId, signer, body.signature);
}

function verifyWallet(transferId: string, signer: Signer, signature: string): Verification {
  if (!signer.walletAddress) return reject('No wallet is linked to your account', 400);

  const message = transferSignMessage(transferId);
  let recovered: string;
  try {
    recovered = ethers.verifyMessage(message, signature);
  } catch {
    return reject('Invalid signature');
  }
  if (recovered.toLowerCase() !== signer.walletAddress.toLowerCase()) {
    return reject('This signature was not made by the wallet linked to your account');
  }
  return { valid: true, proof: { signatureType: 'wallet', address: recovered, message, signature } };
}

async function verifyPasskey(transferId: string, signer: Signer, authResponse: PasskeyBody['authResponse']): Promise<Verification> {
  // Read and deleted in one step: each challenge allows a single attempt
  const challenge = await redis.getdel(transferChallengeKey(transferId, signer.id));
  if (!challenge) return reject('Challenge expired or not found. Request a new challenge.', 400);

  const credential = await prisma.passkeyCredential.findUnique({ where: { credentialId: authResponse.id } });
  if (!credential || credential.userId !== signer.id) {
    return reject('This passkey is not registered to your account');
  }

  const verification = await verifyAuthenticationResponse({
    response: { ...authResponse, clientExtensionResults: {} },
    expectedChallenge: challenge,
    expectedOrigin: EXPECTED_ORIGIN,
    expectedRPID: RP_ID,
    credential: toWebAuthnCredential(credential),
    requireUserVerification: true,
  }).catch((err: unknown) => {
    console.warn('Transfer passkey signature rejected:', err instanceof Error ? err.message : err);
    return null;
  });
  if (!verification?.verified) return reject('Invalid signature');

  await prisma.passkeyCredential.update({
    where: { id: credential.id },
    data: { counter: BigInt(verification.authenticationInfo.newCounter), lastUsedAt: new Date() }
  });

  const { authenticatorData, clientDataJSON, signature } = authResponse.response;
  return {
    valid: true,
    proof: {
      signatureType: 'passkey',
      credentialId: credential.credentialId,
      publicKey: isoBase64URL.fromBuffer(new Uint8Array(credential.publicKey)),
      authenticatorData,
      clientDataJSON,
      signature,
    },
  };
}
