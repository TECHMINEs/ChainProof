interface AcceptableTransfer {
  status: string;
  fromUserId: string;
  toUserId: string;
}

interface Acceptor {
  id: string;
  role: string;
  isActive: boolean;
}

type Acceptance<S> =
  | { allowed: true; onBehalf: boolean; signer: S }
  | { allowed: false; error: string; status: number };

/**
 * Who may accept a transfer: the receiving officer, or an admin acting on their behalf. An admin
 * who started the transfer may not also accept it for the other side, since one person would then
 * have made both halves of the hand-off.
 */
export function checkMayAccept<S extends Acceptor>(transfer: AcceptableTransfer, signer: S | null): Acceptance<S> {
  if (!signer?.isActive) return { allowed: false, error: 'Account is inactive', status: 403 };

  const onBehalf = transfer.toUserId !== signer.id;
  if (onBehalf && signer.role !== 'ADMIN') {
    return { allowed: false, error: 'Forbidden: only receiving officer or administrator can accept', status: 403 };
  }
  if (onBehalf && transfer.fromUserId === signer.id) {
    return { allowed: false, error: 'You started this transfer, so you cannot also accept it for the receiving officer', status: 403 };
  }
  if (transfer.status !== 'PENDING') return { allowed: false, error: 'Transfer already processed', status: 400 };

  return { allowed: true, onBehalf, signer };
}
