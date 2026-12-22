import {
  sampleAnalytics, sampleAuditLogs, sampleCases, sampleEvidence, sampleIntegrityResult, sampleSigningMethods, sampleTransfers,
  sampleUsers, sampleVerification,
} from './demoData';
import { BASE_PATH, IS_DEMO } from '@/lib/basePath';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const notFound = (what: string) => json({ error: `${what} not found` }, 404);

// /evidence/demo, /cases/demo and /verify/demo open the first record.
const findEvidence = (id: string) =>
  id === 'demo' ? sampleEvidence[0] : sampleEvidence.find((e) => e.id === id || e.evidenceNumber === id);
const findCase = (id: string) => (id === 'demo' ? sampleCases[0] : sampleCases.find((c) => c.id === id));

const paging = (params: URLSearchParams, fallback: number) => ({
  page: Math.max(1, Number(params.get('page')) || 1),
  pageSize: Math.max(1, Number(params.get('pageSize')) || fallback),
});

async function answer(method: string, url: URL, body: unknown): Promise<Response> {
  const path = url.pathname.slice(BASE_PATH.length).replace(/\/$/, '');
  const [, , area, id = '', action] = path.split('/');
  const params = url.searchParams;
  const [admin] = sampleUsers;

  if (path === '/api/auth/login') return json({ success: true, token: 'demo', user: admin });
  if (path === '/api/auth/logout') return json({ success: true });
  if (path === '/api/auth/me') return json({ user: admin });

  if (path === '/api/qr/scan') {
    const { qrData = '' } = JSON.parse(typeof body === 'string' ? body : '{}') as { qrData?: string };
    const found = findEvidence(qrData.replace('chainproof://evidence/', ''));
    return found
      ? json({ data: { evidenceId: found.id, evidenceNumber: found.evidenceNumber, status: found.status, type: found.type } })
      : notFound('Evidence');
  }

  // Nothing is stored in the demo, so a change is refused instead of appearing to succeed.
  // Challenge requests are the first step of a change, so they are refused before any passkey or wallet prompt.
  if (method !== 'GET' || /\/(sign-challenge|link-challenge|register-options)$/.test(path)) {
    return json({ error: 'This browser demo is read-only. Run ChainProof locally to save changes.' }, 403);
  }

  if (area === 'evidence' && !id) {
    const { page, pageSize } = paging(params, 10);
    const search = params.get('search')?.trim().toLowerCase();
    const status = params.get('status');
    const type = params.get('type');
    const matches = sampleEvidence.filter((e) =>
      (!search || e.evidenceNumber.toLowerCase().includes(search) || e.description.toLowerCase().includes(search)) &&
      (!status || e.status === status) &&
      (!type || e.type === type)
    );
    return json({ evidence: matches.slice((page - 1) * pageSize, page * pageSize), total: matches.length, page, pageSize });
  }
  if (area === 'evidence') {
    const found = findEvidence(id);
    if (!found) return notFound('Evidence');
    if (action === 'verify-integrity') return json(sampleIntegrityResult(found));
    if (action === 'timeline') return json({ data: sampleTransfers.filter((t) => t.evidenceId === found.id) });
    return json({ data: found });
  }

  if (area === 'cases' && !id) return json({ cases: sampleCases, total: sampleCases.length, page: 1, pageSize: 20 });
  if (area === 'cases') {
    const found = findCase(id);
    return found ? json({ data: found }) : notFound('Case');
  }

  if (area === 'verify') {
    const found = findEvidence(id);
    return found ? json({ data: sampleVerification(found) }) : notFound('Evidence');
  }

  if (path === '/api/admin/audit-logs') {
    const { page, pageSize } = paging(params, 20);
    const severity = params.get('severity');
    const logs = sampleAuditLogs.filter((l) => (!severity || l.severity === severity) && (params.get('flagged') !== 'true' || l.flagged));
    return json({ logs: logs.slice((page - 1) * pageSize, page * pageSize), total: logs.length, page, pageSize });
  }

  switch (path) {
    case '/api/auth/signing-methods': return json({ data: sampleSigningMethods });
    case '/api/transfers': return json({ data: sampleTransfers });
    case '/api/admin/users': return json({ data: sampleUsers });
    case '/api/users/officers': return json({ data: sampleUsers.filter((u) => u.role !== 'ADMIN') });
    case '/api/analytics/overview': return json({ data: sampleAnalytics.overview });
    case '/api/analytics/transfers-by-day': return json({ data: sampleAnalytics.transfersByDay });
    case '/api/analytics/evidence-by-type': return json({ data: sampleAnalytics.evidenceByType });
    case '/api/analytics/officer-activity': return json({ data: sampleAnalytics.officerActivity });
    case '/api/analytics/anomalies': return json({ data: [] });
    default: return notFound('Resource');
  }
}

/**
 * Answers API calls from sample data on GitHub Pages, which has no server. Outside the demo every
 * request reaches the real API, so sample evidence never masks an error.
 */
export function setupDemoInterceptor() {
  if (typeof window === 'undefined' || !IS_DEMO) return;

  const originalFetch = window.fetch;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin || !/^\/api\//.test(url.pathname.slice(BASE_PATH.length)) && !url.pathname.startsWith('/api/')) {
      return originalFetch(input, init);
    }
    if (url.pathname.startsWith('/api/')) url.pathname = BASE_PATH + url.pathname;
    return answer((init?.method ?? 'GET').toUpperCase(), url, init?.body);
  };
}
