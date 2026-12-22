import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { serverError } from '@/lib/http/errors';

/** The passkeys and wallet the signed-in user can sign custody transfers with. */
export async function GET() {
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        walletAddress: true,
        passkeyCredentials: {
          select: { id: true, deviceType: true, createdAt: true, lastUsedAt: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    return NextResponse.json({ data: { passkeys: user.passkeyCredentials, walletAddress: user.walletAddress } });
  } catch (error) {
    return serverError('/api/auth/signing-methods', error);
  }
}
