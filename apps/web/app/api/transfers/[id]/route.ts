import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { serverError } from '@/lib/http/errors';
import { publicUserSelect } from '@/lib/selects';

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const transfer = await prisma.transfer.findUnique({
      where: { id: params.id },
      include: {
        evidence: true,
        fromUser: { select: publicUserSelect },
        toUser: { select: publicUserSelect },
      },
    });

    if (!transfer) return NextResponse.json({ error: 'Not Found' }, { status: 404 });

    return NextResponse.json({ data: transfer });
  } catch (error) {
    return serverError('/api/transfers/[id]', error, 'Internal Server Error');
  }
}
