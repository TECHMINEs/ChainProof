"use client"
import React from 'react'
import Icon from '@/components/Icon'
import type { IntegrityVerificationResult } from '@chainproof/types'

export interface ThreeLayerVerificationProps {
  result?: IntegrityVerificationResult
  isLoading?: boolean
}

function LayerIcon({ status }: { status?: { checked?: boolean; matches?: boolean } }) {
  if (!status?.checked) return <Icon name="clock" className="w-4 h-4 mr-2 text-neutral-500" />
  return status.matches
    ? <Icon name="check" className="w-4 h-4 mr-2 text-green-500" />
    : <Icon name="cross" className="w-4 h-4 mr-2 text-red-500" />
}

export function ThreeLayerVerification({ result, isLoading }: ThreeLayerVerificationProps) {
  if (isLoading) {
    return <div className="p-4 rounded-lg bg-[#0a0a0a] dark:bg-[#111111] animate-pulse h-32" />
  }
  if (!result) return <p className="text-sm text-neutral-400">Verification unavailable.</p>;

  const dbStatus = result.dbStatus;
  const ipfsStatus = result.ipfsStatus;
  const chainStatus = result.chainStatus;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {/* DB Layer */}
      <div className={`p-4 rounded-lg border ${!dbStatus?.checked ? 'border-line dark:border-line' : dbStatus.matches ? 'border-green-500 bg-green-950/40 dark:bg-green-900/20' : 'border-red-500 bg-red-950/40 dark:bg-red-900/20'}`}>
        <h3 className="font-bold mb-2 dark:text-white flex items-center">
          <LayerIcon status={dbStatus} />
          Database Layer
        </h3>
        <p className="text-xs truncate text-neutral-400 dark:text-neutral-300">Hash: {dbStatus?.hash || 'N/A'}</p>
      </div>

      {/* IPFS Layer */}
      <div className={`p-4 rounded-lg border ${!ipfsStatus?.checked ? 'border-line dark:border-line' : ipfsStatus.matches ? 'border-green-500 bg-green-950/40 dark:bg-green-900/20' : 'border-red-500 bg-red-950/40 dark:bg-red-900/20'}`}>
        <h3 className="font-bold mb-2 dark:text-white flex items-center">
          <LayerIcon status={ipfsStatus} />
          IPFS Layer
        </h3>
        <p className="text-xs truncate text-neutral-400 dark:text-neutral-300">Hash: {ipfsStatus?.hash || 'N/A'}</p>
      </div>

      {/* Contract Layer */}
      <div className={`p-4 rounded-lg border ${!chainStatus?.checked ? 'border-line dark:border-line' : chainStatus.matches ? 'border-green-500 bg-green-950/40 dark:bg-green-900/20' : 'border-red-500 bg-red-950/40 dark:bg-red-900/20'}`}>
        <h3 className="font-bold mb-2 dark:text-white flex items-center">
          <LayerIcon status={chainStatus} />
          Blockchain Layer
        </h3>
        <p className="text-xs truncate text-neutral-400 dark:text-neutral-300">Hash: {chainStatus?.hash || 'N/A'}</p>
      </div>
    </div>
  )
}
