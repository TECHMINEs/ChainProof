import type { Evidence } from '@prisma/client';

type HashedFields = Pick<Evidence,
  'evidenceNumber' | 'caseId' | 'description' | 'quantity' | 'unit' | 'collectionDate' | 'collectionLocation' | 'registrarId' | 'imageUrls'>;

/**
 * The exact metadata that is hashed when an exhibit is registered, and hashed again to check it.
 * Both sides must build it here: any difference in format looks like tampering.
 */
export const evidenceMetadata = (evidence: HashedFields) => ({
  evidenceNumber: evidence.evidenceNumber,
  caseId: evidence.caseId,
  description: evidence.description,
  quantity: evidence.quantity,
  unit: evidence.unit || null,
  collectionDate: evidence.collectionDate.toISOString(),
  collectionLocation: evidence.collectionLocation,
  registrarId: evidence.registrarId,
  imageUrl: evidence.imageUrls[0] ?? null,
});
