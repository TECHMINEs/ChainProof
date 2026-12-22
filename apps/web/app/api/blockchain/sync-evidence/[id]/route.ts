import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { registerEvidenceOnChain } from '@/lib/blockchain/custody';
import { serverError } from '@/lib/http/errors';

export async function POST(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (session.user.role !== 'ADMIN' && session.user.role !== 'REGISTRAR') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const evidence = await prisma.evidence.findUnique({
      where: { id: params.id },
    });

    if (!evidence) return NextResponse.json({ error: 'Not Found' }, { status: 404 });
    if (evidence.chainSyncStatus === 'SYNCED') {
      return NextResponse.json({ error: 'Already synced to blockchain' }, { status: 400 });
    }

    // The signing wallet needs REGISTRAR_ROLE or ADMIN_ROLE on the contract.
    let updated;
    try {
      updated = await registerEvidenceOnChain(evidence);
    } catch (err) {
      console.error('Contract transaction failed', err);
      return NextResponse.json({ error: 'Blockchain transaction failed' }, { status: 500 });
    }
    if (updated.chainSyncStatus !== 'SYNCED') {
      return NextResponse.json({ error: 'The blockchain already holds a different hash for this evidence' }, { status: 409 });
    }

    return NextResponse.json({ data: updated });
  } catch (error) {
    return serverError('/api/blockchain/sync-evidence/[id]', error, 'Internal Server Error');
  }
}
