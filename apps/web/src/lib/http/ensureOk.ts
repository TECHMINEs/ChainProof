/** Throws a user-facing message when the API rejects a request. */
export async function ensureOk(res: Response) {
  if (res.ok) return;
  const body = await res.json().catch(() => ({}));
  throw new Error(typeof body.error === 'string' ? body.error : `Request failed (${res.status})`);
}
