import type {
  AnalyticsOverview, AuditLog, AuthUser, Case, Evidence, EvidenceByTypeEntry, IntegrityVerificationResult,
  OfficerActivity, PublicVerificationResult, SigningMethods, Transfer, TransfersByDayEntry, UserSummary,
} from '@chainproof/types';

// Sample data for the browser demo. Everything is typed with the API's own response types, and
// totals are derived from the records, so the screens cannot drift from what the server returns.

const user = (
  employeeId: string, name: string, role: AuthUser['role'], department: string, badgeNumber: string,
): AuthUser => ({
  id: employeeId, employeeId, name, role, department, badgeNumber, isActive: true,
  email: `${employeeId.toLowerCase()}@chainproof.example`,
});

export const sampleUsers: AuthUser[] = [
  user('ADMIN-001', 'System Administrator', 'ADMIN', 'Digital Forensics Unit', 'DFU-001'),
  user('OFFICER-003', 'Det. M. Vance', 'OFFICER', 'Financial Crimes', 'FC-118'),
  user('OFFICER-004', 'Officer R. Miller', 'OFFICER', 'Field Operations', 'FO-204'),
  user('OFFICER-005', 'Agent S. Ross', 'OFFICER', 'Corporate Audit', 'CA-037'),
  user('CUSTODIAN-001', 'Central Lab Custodian', 'REGISTRAR', 'Central Crime Lab', 'CL-009'),
];

// The demo has no server to register a passkey or wallet with
export const sampleSigningMethods: SigningMethods = { passkeys: [], walletAddress: null };

const summary = (id: string): UserSummary => {
  const found = sampleUsers.find((u) => u.id === id)!;
  return {
    id: found.id, name: found.name, employeeId: found.employeeId, role: found.role,
    department: found.department, badgeNumber: found.badgeNumber ?? undefined,
  };
};

const caseRecords: Case[] = [
  {
    id: 'CASE-2026-089',
    caseNumber: 'CASE-2026-089',
    title: 'Operation Cipherlock — Financial Cyberforensics',
    description: 'Investigation into unauthorized cryptographic exfiltration from regional financial node.',
    incidentDate: '2026-11-05T08:00:00Z',
    incidentLocation: 'Regional financial node',
    status: 'OPEN',
    priority: 'CRITICAL',
    officerId: 'OFFICER-003',
    officer: summary('OFFICER-003'),
    createdAt: '2026-11-05T08:00:00Z',
    updatedAt: '2026-11-12T11:15:00Z',
  },
  {
    id: 'CASE-2026-104',
    caseNumber: 'CASE-2026-104',
    title: 'State vs. Ledger Systems — Asset Verification',
    description: 'Custody verification and document forensic analysis for corporate audit.',
    incidentDate: '2026-11-07T11:20:00Z',
    incidentLocation: 'Ledger Systems records office',
    status: 'UNDER_REVIEW',
    priority: 'MEDIUM',
    officerId: 'OFFICER-005',
    officer: summary('OFFICER-005'),
    createdAt: '2026-11-07T11:20:00Z',
    updatedAt: '2026-11-08T16:45:00Z',
  },
];

type EvidenceFixture = Pick<Evidence,
  'id' | 'caseId' | 'registrarId' | 'type' | 'status' | 'description' | 'collectionDate' | 'collectionLocation'
  | 'storageLocation' | 'sha256Hash' | 'transferCount'>;

const evidence = (item: EvidenceFixture): Evidence => {
  const { id, caseNumber, title, status } = caseRecords.find((c) => c.id === item.caseId)!;
  return {
    ...item,
    evidenceNumber: item.id,
    case: { id, caseNumber, title, status },
    registrar: summary(item.registrarId),
    quantity: 1,
    imageUrls: [],
    integrityScore: 100,
    tags: [],
    // The demo has no chain connection, so nothing claims to be anchored
    chainSyncStatus: 'PENDING',
    createdAt: item.collectionDate,
    updatedAt: item.collectionDate,
  };
};

export const sampleEvidence: Evidence[] = [
  evidence({
    id: 'EV-2026-001',
    caseId: 'CASE-2026-089',
    registrarId: 'OFFICER-003',
    type: 'DIGITAL',
    status: 'STORED',
    description: 'Encrypted NVMe SSD (1TB) seized from primary suspect workstation. SHA-256 hashed on seizure.',
    collectionDate: '2026-11-10T14:30:00Z',
    collectionLocation: 'Suspect workstation, Room 4',
    storageLocation: 'Forensics Vault Shelf A-12',
    sha256Hash: '1f46d7e354f4ae2a7c5b793927a01a87e791f1b4b39d905fe493bc6ce2940cd4',
    transferCount: 1,
  }),
  evidence({
    id: 'EV-2026-002',
    caseId: 'CASE-2026-089',
    registrarId: 'OFFICER-004',
    type: 'DIGITAL',
    status: 'IN_TRANSIT',
    description: 'Mobile Smartphone (Hardware Token Extracted). SIM sealed in Faraday container.',
    collectionDate: '2026-11-11T09:15:00Z',
    collectionLocation: 'Suspect residence',
    storageLocation: 'In transit to Central Crime Lab',
    sha256Hash: 'dd8b70ecd7d302f6aac61669323784735e57fa0f8139a82d69068b26d4b3a01c',
    transferCount: 0,
  }),
  evidence({
    id: 'EV-2026-003',
    caseId: 'CASE-2026-104',
    registrarId: 'OFFICER-005',
    type: 'DOCUMENT',
    status: 'VERIFIED',
    description: 'Ledger documents with verified cryptographic signature stamps.',
    collectionDate: '2026-11-08T16:45:00Z',
    collectionLocation: 'Ledger Systems records office',
    storageLocation: 'Evidence Room B, Locker 4',
    sha256Hash: '370cd64b91dc7eebfaca8ecc256d803844eb26505448900385e7762bf6beb8c0',
    transferCount: 0,
  }),
];

export const sampleCases = caseRecords.map((record) => {
  const exhibits = sampleEvidence.filter((e) => e.caseId === record.id);
  return { ...record, evidence: exhibits, evidenceCount: exhibits.length };
});

const transfer = (
  item: Pick<Transfer, 'id' | 'evidenceId' | 'fromUserId' | 'toUserId' | 'purpose' | 'status' | 'transferredAt'>,
): Transfer => ({
  ...item,
  evidence: sampleEvidence.find((e) => e.id === item.evidenceId),
  fromUser: summary(item.fromUserId),
  toUser: summary(item.toUserId),
});

export const sampleTransfers: Transfer[] = [
  transfer({
    id: 'TR-2026-441',
    evidenceId: 'EV-2026-001',
    fromUserId: 'OFFICER-003',
    toUserId: 'ADMIN-001',
    purpose: 'Digital Forensics Imaging & Bitstream Analysis',
    status: 'COMPLETED',
    transferredAt: '2026-11-10T16:00:00Z',
  }),
  transfer({
    id: 'TR-2026-442',
    evidenceId: 'EV-2026-002',
    fromUserId: 'OFFICER-004',
    toUserId: 'CUSTODIAN-001',
    purpose: 'Secure transit to hardware forensics division',
    status: 'PENDING',
    transferredAt: '2026-11-12T11:15:00Z',
  }),
];

export function sampleIntegrityResult(item: Evidence): IntegrityVerificationResult {
  return {
    evidenceId: item.id,
    dbStatus: { checked: true, hash: item.sha256Hash, matches: true },
    ipfsStatus: { checked: false, matches: false },
    chainStatus: { checked: false, matches: false },
    integrityScore: item.integrityScore,
    discrepancies: [],
    verifiedAt: item.updatedAt,
  };
}

export const sampleVerification = (item: Evidence): PublicVerificationResult => ({
  evidenceNumber: item.evidenceNumber,
  caseNumber: item.case?.caseNumber ?? 'N/A',
  currentStatus: item.status,
  integrityScore: item.integrityScore,
  blockchainVerified: false,
  lastVerifiedAt: item.updatedAt,
  transferCount: item.transferCount ?? 0,
  verificationToken: item.sha256Hash ?? '',
});

const auditLog = (
  id: string, userId: string, action: string, entityType: string, entityId: string,
  severity: AuditLog['severity'], createdAt: string,
): AuditLog => ({ id, userId, user: summary(userId), action, entityType, entityId, severity, flagged: false, createdAt });

export const sampleAuditLogs: AuditLog[] = [
  auditLog('LOG-006', 'ADMIN-001', 'EVIDENCE_ACCESSED', 'Evidence', 'EV-2026-001', 'LOW', '2026-11-14T10:00:00Z'),
  auditLog('LOG-005', 'OFFICER-004', 'TRANSFER_INITIATED', 'Transfer', 'TR-2026-442', 'MEDIUM', '2026-11-12T11:15:00Z'),
  auditLog('LOG-004', 'OFFICER-004', 'EVIDENCE_REGISTERED', 'Evidence', 'EV-2026-002', 'LOW', '2026-11-11T09:15:00Z'),
  auditLog('LOG-003', 'ADMIN-001', 'TRANSFER_COMPLETED', 'Transfer', 'TR-2026-441', 'MEDIUM', '2026-11-10T16:00:00Z'),
  auditLog('LOG-002', 'OFFICER-003', 'EVIDENCE_REGISTERED', 'Evidence', 'EV-2026-001', 'LOW', '2026-11-10T14:30:00Z'),
  auditLog('LOG-001', 'OFFICER-005', 'EVIDENCE_REGISTERED', 'Evidence', 'EV-2026-003', 'LOW', '2026-11-08T16:45:00Z'),
];

const overview: AnalyticsOverview = {
  totalCases: sampleCases.length,
  totalEvidence: sampleEvidence.length,
  totalTransfers: sampleTransfers.length,
  tamperAlerts: 0,
  avgIntegrityScore: 100,
  activeOfficers: sampleUsers.filter((u) => u.role === 'OFFICER').length,
};

const transfersByDay: TransfersByDayEntry[] = ['08', '09', '10', '11', '12', '13', '14'].map((day) => ({
  date: `Nov ${day}`,
  count: sampleTransfers.filter((t) => t.transferredAt.startsWith(`2026-11-${day}`)).length,
}));

const evidenceByType: EvidenceByTypeEntry[] = (['DIGITAL', 'DOCUMENT'] as const).map((type) => {
  const count = sampleEvidence.filter((e) => e.type === type).length;
  return { type, count, percentage: Math.round((count / sampleEvidence.length) * 100) };
});

const officerActivity: OfficerActivity[] = sampleUsers.filter((u) => u.role === 'OFFICER').map((u) => ({
  userId: u.id,
  name: u.name,
  badgeNumber: u.badgeNumber ?? undefined,
  role: u.role,
  department: u.department,
  transfersInitiated: sampleTransfers.filter((t) => t.fromUserId === u.id).length,
  transfersReceived: sampleTransfers.filter((t) => t.toUserId === u.id).length,
  avgResponseHours: 0,
  evidenceRegistered: sampleEvidence.filter((e) => e.registrarId === u.id).length,
}));

export const sampleAnalytics = { overview, transfersByDay, evidenceByType, officerActivity };
