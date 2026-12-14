import { expect, vi } from 'vitest';

export const INLINE_WRITE_BUTTON_RE =
  /^(?:approve|save|skip|resend|reject|submit)(?:\s+(?:now|draft|changes|step|link|grant|request|invite|form|entry|item|it))?$|^confirm\s+(?:write|save|submit|action|delete)$/i;

export const RAW_CODE_PATTERNS: readonly RegExp[] = [
  /\bUS-[A-Z]{2,3}\b/,
  /\b[a-z]+_[a-z0-9_]+\b/,
  /Section\s+\d+\s*\([a-z0-9_-]+\)/i,
  /@api\//,
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
];

export const VALID_SIZE_CLASSES = new Set(['1x1', 'wide', 'tall', 'large']);
export const VALID_TONES = new Set(['ok', 'warn', 'quiet', 'danger']);
const SUMMARY_TOTALS_KINDS = new Set(['actions', 'feed', 'checklist', 'calendar']);

function stripHiddenText(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  for (const node of clone.querySelectorAll('.sr-only, [aria-hidden="true"]')) node.remove();
  return (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export function extractButtonActionText(button: HTMLElement): string {
  if (button.closest('li')) {
    const content = [...button.children].find(
      (child) => child.tagName === 'SPAN' && child.getAttribute('aria-hidden') !== 'true',
    );
    const titleEl = content?.firstElementChild;
    if (titleEl && titleEl.tagName === 'SPAN') return stripHiddenText(titleEl);
  }
  return stripHiddenText(button);
}

export function collectElementText(root: Element): string {
  const parts: string[] = [];
  const walk = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walk.nextNode();
  while (node) {
    const val = (node.nodeValue ?? '').trim();
    if (val) parts.push(val);
    node = walk.nextNode();
  }
  return parts.join(' ');
}

export function assertSummaryFaceRules(
  kind: string,
  size: string,
  text: string,
  buttons: HTMLElement[],
): void {
  expect(buttons).toHaveLength(0);
  if (SUMMARY_TOTALS_KINDS.has(kind) || (kind === 'roster' && size !== '1x1')) {
    expect(text).toContain('Totals only.');
  }
}

export function createSafeApiStub<T extends Record<string, unknown>>(actual: T): T {
  const ok = () => vi.fn().mockResolvedValue({ data: [], error: null });
  const spread = (k: keyof T) => actual[k] as Record<string, unknown>;
  const nowIso = new Date().toISOString();
  const job = {
    id: 'job-1',
    job_type: 'grant_draft',
    status: 'completed',
    created_at: nowIso,
    updated_at: nowIso,
    result: null,
  };
  const emptyRows = vi
    .fn()
    .mockResolvedValue({ data: { rows: [], nextCursor: null }, error: null });
  return {
    ...actual,
    listMemberTasksAssignedToMe: ok(),
    listDonorPledges: ok(),
    listLibraryItems: ok(),
    queryPrograms: ok(),
    queryWorkspaceGrants: ok(),
    queryDonationsSummary: vi.fn().mockResolvedValue({ data: null, error: null }),
    orgActivityApi: { ...spread('orgActivityApi'), listOrgActivity: emptyRows },
    eventsApi: { ...spread('eventsApi'), listUpcomingForInbox: ok() },
    financialsApi: { ...spread('financialsApi'), listInvoices: ok() },
    grantsApi: { ...spread('grantsApi'), listApplicationsEnriched: ok() },
    workspaceCardLayoutApi: { ...spread('workspaceCardLayoutApi'), load: ok(), arrange: ok() },
    agentTaskFeed: {
      ...spread('agentTaskFeed'),
      listAgentWorkItems: vi.fn().mockResolvedValue({ data: [], error: null, orgClock: null }),
      listAgentJobs: vi.fn().mockResolvedValue({ data: [job], error: null }),
    },
  };
}
