import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { readLocal } from '@/lib/storage/localStore';

/** Serves evidence photos and reports kept on this machine, for installs without Cloudinary. */
export async function GET(_req: Request, props: { params: Promise<{ name: string }> }) {
  const { name } = await props.params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const file = await readLocal(name);
  if (!file) return NextResponse.json({ error: 'File not found' }, { status: 404 });

  return new NextResponse(new Uint8Array(file.body), {
    headers: { 'Content-Type': file.contentType, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=3600' },
  });
}
