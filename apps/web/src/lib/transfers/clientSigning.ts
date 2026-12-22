import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import type { SignTransferRequest } from '@chainproof/types';
import { ensureOk } from '@/lib/http/ensureOk';
import { transferSignMessage } from './message';

const postJson = async (url: string, body: unknown) => {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  await ensureOk(res);
};

const getJson = async (url: string) => {
  const res = await fetch(url);
  await ensureOk(res);
  return res.json();
};

const submit = (transferId: string, body: SignTransferRequest) => postJson(`/api/transfers/${transferId}/sign`, body);

const errorCode = (err: unknown) =>
  typeof err === 'object' && err !== null && 'code' in err ? (err as { code: unknown }).code : undefined;

/** Replaces the raw browser and wallet errors for a dismissed prompt with a plain sentence. */
async function prompt<T>(ask: Promise<T>, cancelled: string): Promise<T> {
  try {
    return await ask;
  } catch (err) {
    const dismissed = (err instanceof Error && err.name === 'NotAllowedError') || errorCode(err) === 'ACTION_REJECTED';
    throw dismissed ? new Error(cancelled) : err;
  }
}

export async function acceptWithPasskey(transferId: string, reason?: string) {
  const optionsJSON = await getJson(`/api/transfers/${transferId}/sign-challenge`);
  const authResponse = await prompt(startAuthentication({ optionsJSON }), 'The passkey prompt was cancelled or timed out. The transfer was not accepted.');
  await submit(transferId, { signatureType: 'passkey', authResponse, reason });
}

/** Asks the browser wallet to sign as `address`, which must be one of its connected accounts. */
async function signWithWallet(address: string, message: string, cancelled: string) {
  if (!window.ethereum) throw new Error('No browser wallet found. Install MetaMask or a compatible wallet.');
  const { BrowserProvider } = await import('ethers');
  const provider = new BrowserProvider(window.ethereum);
  const accounts: string[] = await prompt(provider.send('eth_requestAccounts', []), cancelled);
  if (!accounts.some((a) => a.toLowerCase() === address.toLowerCase())) {
    throw new Error(`Your wallet is not connected as ${address}. Switch to that account and try again.`);
  }
  const signer = await provider.getSigner(address);
  return prompt(signer.signMessage(message), cancelled);
}

export async function acceptWithWallet(transferId: string, walletAddress: string, reason?: string) {
  const signature = await signWithWallet(walletAddress, transferSignMessage(transferId), 'The wallet request was cancelled. The transfer was not accepted.');
  await submit(transferId, { signatureType: 'wallet', signature, reason });
}

export async function registerPasskey() {
  const optionsJSON = await getJson('/api/auth/passkey/register-options');
  let response;
  try {
    response = await prompt(startRegistration({ optionsJSON }), 'The passkey prompt was cancelled or timed out. Nothing was registered.');
  } catch (err) {
    if (err instanceof Error && err.name === 'InvalidStateError') throw new Error('This device already has a passkey for your account.');
    throw err;
  }
  await postJson('/api/auth/passkey/register-verify', response);
}

export async function linkWallet(address: string) {
  const { message } = await getJson('/api/auth/wallet/link-challenge');
  const signature = await signWithWallet(address, message, 'The wallet request was cancelled. Nothing was linked.');
  await postJson('/api/auth/wallet/verify', { address, signature });
}
