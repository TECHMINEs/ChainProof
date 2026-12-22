import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { serverError } from '@/lib/http/errors';

export async function GET(_req: Request, props: { params: Promise<{ reportId: string }> }) {
  const params = await props.params;
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const report = await prisma.report.findUnique({
      where: { id: params.reportId }
    });

    if (!report || !report.pdfUrl) {
      return NextResponse.json({ error: 'Report not available' }, { status: 404 });
    }

    // Set by hand because a locally stored report has a relative address, which redirect() refuses
    return new NextResponse(null, { status: 307, headers: { Location: report.pdfUrl } });
  } catch (error) {
    return serverError('/api/reports/download/[reportId]', error, 'Internal Server Error');
  }
}
