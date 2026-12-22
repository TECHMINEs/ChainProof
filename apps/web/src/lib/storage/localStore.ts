import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

const TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  pdf: 'application/pdf',
};
const FILE_NAME = /^[0-9a-f-]{36}\.([a-z]+)$/;

const uploadDir = () => process.env.UPLOAD_DIR || path.join(process.cwd(), '.uploads');

/** Read from the file's own first bytes, so a mislabelled upload is never served as something else. */
function fileType(buffer: Buffer): string | null {
  const head = buffer.toString('latin1', 0, 12);
  if (head.startsWith('\x89PNG')) return 'png';
  if (head.startsWith('\xff\xd8\xff')) return 'jpg';
  if (head.startsWith('GIF8')) return 'gif';
  if (head.startsWith('RIFF') && head.endsWith('WEBP')) return 'webp';
  if (head.startsWith('%PDF')) return 'pdf';
  return null;
}

/** Keeps a file on this machine when Cloudinary is not set up. Signed-in users open it at the returned path. */
export async function saveLocally(buffer: Buffer): Promise<string> {
  const type = fileType(buffer);
  if (!type) throw new Error('Unsupported file type');
  const name = `${crypto.randomUUID()}.${type}`;
  await fs.mkdir(uploadDir(), { recursive: true });
  await fs.writeFile(path.join(uploadDir(), name), buffer);
  return `/api/files/${name}`;
}

export async function readLocal(name: string): Promise<{ body: Buffer; contentType: string } | null> {
  const contentType = TYPES[FILE_NAME.exec(name)?.[1] ?? ''];
  if (!contentType) return null;
  const body = await fs.readFile(path.join(uploadDir(), name)).catch(() => null);
  return body && { body, contentType };
}
