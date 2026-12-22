'use client'
import React, { useCallback, useEffect, useState } from 'react'
import ErrorBoundary from '@/components/ErrorBoundary'
import { WalletConnectButton } from '@/components/blockchain/WalletConnectButton'
import { ensureOk } from '@/lib/http/ensureOk'
import { linkWallet, registerPasskey } from '@/lib/transfers/clientSigning'
import type { SigningMethods } from '@chainproof/types'

export default function SigningMethodsPage() {
  const [methods, setMethods] = useState<SigningMethods | null>(null)
  const [busy, setBusy] = useState<'passkey' | 'wallet' | null>(null)
  const [changingWallet, setChangingWallet] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/signing-methods')
      await ensureOk(res)
      setMethods((await res.json()).data)
    } catch {
      setError('Could not load your signing methods. Check your connection and reload.')
    }
  }, [])

  useEffect(() => { load() }, [load])

  const run = async (kind: 'passkey' | 'wallet', task: () => Promise<void>, done: string) => {
    setBusy(kind)
    setError('')
    setNotice('')
    try {
      await task()
      setNotice(done)
      setChangingWallet(false)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  const showConnect = methods && (!methods.walletAddress || changingWallet)

  return (
    <ErrorBoundary>
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="page-title">Signing Methods</h1>
          <p className="page-subtitle">Accepting a custody transfer needs your signature. Set up a passkey, a wallet, or both.</p>
        </div>

        {error && (
          <div role="alert" className="border border-[#FF2626]/60 bg-red-950/30 px-4 py-3 text-sm text-[#FF3B3B]">{error}</div>
        )}
        {notice && (
          <div role="status" className="border border-line px-4 py-3 text-sm text-green-400">{notice}</div>
        )}

        <section className="card space-y-4" aria-labelledby="passkeys-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="passkeys-heading" className="text-sm font-bold text-white">Passkeys</h2>
              <p className="text-neutral-500 text-xs mt-1">Sign with your fingerprint, face, device PIN or a security key.</p>
            </div>
            <button
              onClick={() => run('passkey', registerPasskey, 'Passkey registered. You can now sign transfers with it.')}
              disabled={busy !== null || !methods}
              className="btn-primary text-xs px-3 py-1.5"
            >
              {busy === 'passkey' ? 'Waiting for passkey...' : 'Register a passkey'}
            </button>
          </div>
          {!methods ? (
            !error && <p className="text-sm text-neutral-500">Loading...</p>
          ) : methods.passkeys.length === 0 ? (
            <p className="text-sm text-neutral-400">No passkey registered yet.</p>
          ) : (
            <ul className="divide-y divide-line border border-line">
              {methods.passkeys.map((p, i) => (
                <li key={p.id} className="flex flex-wrap justify-between gap-2 px-3 py-2 text-sm">
                  <span className="text-white">Passkey {i + 1}{p.deviceType === 'multiDevice' ? ' (synced)' : ' (this device or key only)'}</span>
                  <span className="text-xs text-neutral-400">
                    Added {new Date(p.createdAt).toLocaleDateString()} · {p.lastUsedAt ? `Last used ${new Date(p.lastUsedAt).toLocaleDateString()}` : 'Not used yet'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card space-y-4" aria-labelledby="wallet-heading">
          <div>
            <h2 id="wallet-heading" className="text-sm font-bold text-white">Ethereum wallet</h2>
            <p className="text-neutral-500 text-xs mt-1">Sign with MetaMask or a compatible browser wallet. Signing is free and sends no transaction.</p>
          </div>
          {methods?.walletAddress && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-sm text-white break-all">{methods.walletAddress}</span>
              {!changingWallet && (
                <button onClick={() => setChangingWallet(true)} disabled={busy !== null} className="btn-ghost text-xs px-3 py-1.5">Change wallet</button>
              )}
            </div>
          )}
          {showConnect && (busy === 'wallet'
            ? <p className="text-sm text-neutral-400">Waiting for your wallet...</p>
            : <WalletConnectButton onConnect={(address) => run('wallet', () => linkWallet(address), 'Wallet linked. You can now sign transfers with it.')} />
          )}
        </section>
      </div>
    </ErrorBoundary>
  )
}
