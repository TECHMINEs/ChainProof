import type { AuthenticatorTransportFuture, WebAuthnCredential } from '@simplewebauthn/server';

export const RP_ID = process.env.RP_ID || 'localhost';
export const EXPECTED_ORIGIN = process.env.EXPECTED_ORIGIN || 'http://localhost:3000';

/**
 * Converts stored passkeys to the shapes SimpleWebAuthn expects. Credential IDs are base64url
 * strings on both sides; these helpers are the single place the mapping happens.
 */

const KNOWN_TRANSPORTS = new Set<string>(['ble', 'cable', 'hybrid', 'internal', 'nfc', 'smart-card', 'usb']);

interface StoredPasskey {
  credentialId: string;
  publicKey: Uint8Array;
  counter: bigint | number;
  transports: string[];
}

function toTransports(transports: string[]): AuthenticatorTransportFuture[] {
  return transports.filter((t): t is AuthenticatorTransportFuture => KNOWN_TRANSPORTS.has(t));
}

/** Shape for `allowCredentials` / `excludeCredentials` in option generation. */
export function toCredentialDescriptor(credential: Pick<StoredPasskey, 'credentialId' | 'transports'>) {
  return {
    id: credential.credentialId,
    transports: toTransports(credential.transports),
  };
}

/** Shape for the `credential` argument of `verifyAuthenticationResponse`. */
export function toWebAuthnCredential(credential: StoredPasskey): WebAuthnCredential {
  return {
    id: credential.credentialId,
    publicKey: new Uint8Array(credential.publicKey),
    counter: Number(credential.counter),
    transports: toTransports(credential.transports),
  };
}
