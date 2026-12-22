import { NextResponse } from 'next/server';
import { generateAuthenticationOptions } from '@simplewebauthn/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import redis from '@/lib/redis/client';
import { RP_ID, toCredentialDescriptor } from '@/lib/auth/webauthn';
import { checkMayAccept } from '@/lib/transfers/acceptance';
import { transferChallengeKey } from '@/lib/transfers/verifySignature';
import { serverError } from '@/lib/http/errors';

/** Issues the WebAuthn options, with a fresh challenge, for accepting one transfer with a passkey. */
export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const transfer = await prisma.transfer.findUnique({ where: { id: params.id } });
    if (!transfer) return NextResponse.json({ error: 'Transfer not found' }, { status: 404 });

    const signer = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true, role: true, isActive: true,
        passkeyCredentials: { select: { credentialId: true, transports: true } },
      }
    });
    const access = checkMayAccept(transfer, signer);
    if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });

    const { passkeyCredentials } = access.signer;
    if (passkeyCredentials.length === 0) {
      return NextResponse.json({ error: 'No passkey is registered to your account' }, { status: 400 });
    }

    const options = await generateAuthenticationOptions({
      rpID: RP_ID,
      userVerification: 'required',
      allowCredentials: passkeyCredentials.map(toCredentialDescriptor),
    });
    await redis.setex(transferChallengeKey(params.id, session.user.id), 300, options.challenge);

    return NextResponse.json(options);
  } catch (error) {
    return serverError('/api/transfers/[id]/sign-challenge', error, 'Internal Server Error');
  }
}
