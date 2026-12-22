import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import redis from '@/lib/redis/client';
import { verifyRegistrationResponse } from '@simplewebauthn/server';
import { EXPECTED_ORIGIN, RP_ID } from '@/lib/auth/webauthn';
import { logAudit } from '@/lib/audit/logger';

// The challenge comes from Redis, never from the client.
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();

    const challengeKey = `webauthn_challenge:${session.user.id}`;
    const storedChallenge = await redis.get(challengeKey);
    if (!storedChallenge) {
      return NextResponse.json({ error: 'Registration challenge expired. Please restart passkey setup.' }, { status: 400 });
    }

    const existingCredentials = await prisma.passkeyCredential.findMany({
      where: { userId: session.user.id }
    });

    const verification = await verifyRegistrationResponse({
      response: body,
      expectedChallenge: storedChallenge,
      expectedOrigin: EXPECTED_ORIGIN,
      expectedRPID: RP_ID,
    }).catch((err: unknown) => {
      console.warn('Passkey registration rejected:', err instanceof Error ? err.message : err);
      return null;
    });

    await redis.del(challengeKey);

    if (!verification?.verified || !verification.registrationInfo) {
      return NextResponse.json({ error: 'Verification failed' }, { status: 400 });
    }

    const { credential } = verification.registrationInfo;

    // Reject re-registering an authenticator that is already bound to this account
    if (existingCredentials.some(c => c.credentialId === credential.id)) {
      return NextResponse.json({ error: 'This passkey is already registered.' }, { status: 409 });
    }

    await prisma.passkeyCredential.create({
      data: {
        userId: session.user.id,
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey),
        counter: BigInt(credential.counter),
        transports: (body.response?.transports as string[]) ?? [],
        deviceType: verification.registrationInfo.credentialDeviceType,
        backedUp: verification.registrationInfo.credentialBackedUp,
      }
    });

    // A passkey can sign custody transfers, so adding one is on the record.
    await logAudit({
      userId: session.user.id,
      action: 'PASSKEY_REGISTERED',
      entityType: 'User',
      entityId: session.user.id,
      details: { credentialId: credential.id },
      ipAddress: request.headers.get('x-forwarded-for') ?? undefined,
      userAgent: request.headers.get('user-agent') ?? undefined,
      severity: 'MEDIUM',
    });

    return NextResponse.json({ verified: true });
  } catch (error) {
    console.error('Passkey register-verify error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
