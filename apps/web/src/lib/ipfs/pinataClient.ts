import crypto from 'crypto';

/** True for the stand-in made below when Pinata is not used: nothing is stored on IPFS under it. */
export const isSimulatedCid = (cid: string) => /^Qm[0-9a-f]{44}$/.test(cid);

export async function uploadJSONToIPFS(jsonBody: unknown): Promise<string> {
  const PINATA_JWT = process.env.PINATA_JWT || '';
  const PINATA_API_KEY = process.env.PINATA_API_KEY || '';
  const PINATA_SECRET_API_KEY = process.env.PINATA_SECRET_API_KEY || '';

  if (PINATA_JWT || (PINATA_API_KEY && PINATA_SECRET_API_KEY)) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (PINATA_JWT) {
        headers['Authorization'] = `Bearer ${PINATA_JWT}`;
      } else {
        headers['pinata_api_key'] = PINATA_API_KEY;
        headers['pinata_secret_api_key'] = PINATA_SECRET_API_KEY;
      }

      const response = await fetch('https://api.pinata.cloud/pinning/pinJSONToIPFS', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          pinataContent: jsonBody,
          pinataMetadata: {
            name: `EvidenceMetadata_${Date.now()}`
          }
        })
      });

      if (response.ok) {
        const data = await response.json();
        return data.IpfsHash;
      }
      console.warn(`Pinata API returned status ${response.status} (${response.statusText}). Falling back to simulated IPFS CID.`);
    } catch (error) {
      console.warn('Pinata API request failed, falling back to simulated IPFS CID:', error);
    }
  }

  // Without Pinata, derive a deterministic CIDv0 for local development.
  const serialized = typeof jsonBody === 'string' ? jsonBody : JSON.stringify(jsonBody);
  const digest = crypto.createHash('sha256').update(serialized).digest('hex');
  return `Qm${digest.substring(0, 44)}`;
}
