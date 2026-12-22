'use client'
import React, { useState } from 'react'
import Link from 'next/link'
import type { SigningMethods } from '@chainproof/types'

export type SigningMethod = 'passkey' | 'wallet'

interface AcceptTransferProps {
  methods: SigningMethods | null
  busy: boolean
  onAccept: (method: SigningMethod, reason?: string) => void
  /** Name of the receiving officer when an admin is accepting in their place. */
  onBehalfOf?: string
}

/** Offers the signing methods the user has set up, and asks an admin for a reason when it is not their transfer. */
export function AcceptTransfer({ methods, busy, onAccept, onBehalfOf }: AcceptTransferProps) {
  const [reason, setReason] = useState('')

  if (!methods) return null
  if (methods.passkeys.length === 0 && !methods.walletAddress) {
    return (
      <p className="text-xs text-neutral-300">
        You need a passkey or a linked wallet to accept.{' '}
        <Link href="/signing-methods" className="text-brand-400 underline hover:text-brand-300">Set up signing</Link>
      </p>
    )
  }

  const missingReason = onBehalfOf !== undefined && !reason.trim()
  const accept = (method: SigningMethod) => onAccept(method, onBehalfOf === undefined ? undefined : reason.trim())

  return (
    <>
      {onBehalfOf !== undefined && (
        <input
          type="text"
          value={reason}
          onChange={e => setReason(e.target.value)}
          maxLength={500}
          aria-label={`Reason for accepting on behalf of ${onBehalfOf}`}
          placeholder="Reason (required, kept on record)"
          className="input text-xs w-64 max-w-full"
        />
      )}
      {methods.passkeys.length > 0 && (
        <button onClick={() => accept('passkey')} disabled={busy || missingReason} className="btn-primary text-xs px-3 py-1.5">
          {busy ? 'Signing...' : 'Accept with passkey'}
        </button>
      )}
      {methods.walletAddress && (
        <button onClick={() => accept('wallet')} disabled={busy || missingReason} className={`${methods.passkeys.length > 0 ? 'btn-ghost' : 'btn-primary'} text-xs px-3 py-1.5`}>
          {busy ? 'Signing...' : 'Accept with wallet'}
        </button>
      )}
    </>
  )
}
