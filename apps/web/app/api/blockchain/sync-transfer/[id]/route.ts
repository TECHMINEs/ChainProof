import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { chainConfigured } from '@/lib/blockchain/contractClient';
import { recordTransferOnChain } from '@/lib/blockchain/custody';

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const transfer = await prisma.transfer.findUnique({
      where: { id: params.id },
      include: { evidence: true }
    });

    if (!transfer) return NextResponse.json({ error: 'Transfer not found' }, { status: 404 });

    const { id: userId, role } = session.user;
    const maySync = role === 'ADMIN' || role === 'REGISTRAR' || userId === transfer.fromUserId || userId === transfer.toUserId;
    if (!maySync) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    if (transfer.status !== 'COMPLETED') {
      return NextResponse.json({ error: 'Only completed transfers can be synced to blockchain' }, { status: 400 });
    }

    if (transfer.blockchainTxHash) {
      return NextResponse.json({ error: 'Transfer already synced to blockchain', txHash: transfer.blockchainTxHash }, { status: 400 });
    }

    if (!chainConfigured) {
      return NextResponse.json({ error: 'Blockchain signer or contract address not configured' }, { status: 503 });
    }

    const updated = await recordTransferOnChain(transfer, {
      userId: session.user.id,
      ipAddress: request.headers.get('x-forwarded-for') ?? undefined,
      userAgent: request.headers.get('user-agent') ?? undefined,
    });

    return NextResponse.json({ data: updated });
  } catch (error) {
    console.error('Sync transfer error:', error);
    return NextResponse.json({ error: 'Failed to sync transfer to blockchain' }, { status: 500 });
  }
}
