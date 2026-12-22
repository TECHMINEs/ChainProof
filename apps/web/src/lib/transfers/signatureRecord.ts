import type { TransferSignatureRecord } from '@chainproof/types';

/**
 * One line saying how a completed transfer was signed. Transfers accepted before signatures were
 * enforced hold placeholder text instead of a record, and are labelled as such.
 */
export function describeSignature(toSignature?: string | null): string | null {
  if (!toSignature) return null;

  let record: Partial<TransferSignatureRecord> | null = null;
  try {
    record = JSON.parse(toSignature);
  } catch {
    // Not a signature record
  }
  if (record?.version !== 1 || !record.signedBy) return 'No verified signature';

  const method = record.signatureType === 'passkey' ? 'passkey' : 'wallet';
  return record.onBehalfOf
    ? `Signed by ${record.signedBy.name} (admin, ${method}) on behalf of ${record.onBehalfOf.name}`
    : `Signed with ${method}`;
}
