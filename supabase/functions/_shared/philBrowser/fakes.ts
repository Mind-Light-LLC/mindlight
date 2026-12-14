/**
 * In-memory fakes for browser task tests (cell G4). Test support only: nothing
 * in the runtime imports this file. No `any`, no em dashes.
 */

import type { PhilJob, PhilJobContext } from '../philJobs/types.ts';
import { uuidFromKey } from '../taskRuns/steps.ts';
import type { BrowserTaskDeps, BrowserTaskStore, DraftSettlement } from './deps.ts';
import type { GovernedDraftInsert } from './governed.ts';
import type { MemoryCandidateInsert } from './memory.ts';
import type { BrowserNotice } from './notices.ts';
import type { BrowserWorkItemInsert } from './records.ts';
import type {
  PortalRow,
  RunnerRequest,
  RunnerResponse,
  SiteRow,
  StepInsertRow,
  WorkItemRow,
} from './types.ts';

export const ORG = 'org-browser-g4';
export const USER = '11111111-1111-4111-8111-111111111111';
export const APPROVER = '22222222-2222-4222-8222-222222222222';
export const SITE_ID = '33333333-3333-4333-8333-333333333333';
export const CRED_REF = '44444444-4444-4444-8444-444444444444';
export const JOB_ID = '55555555-5555-4555-8555-555555555555';
export const SESSION_ID = '66666666-6666-4666-8666-666666666666';
export const START_URL = 'https://portal.example.org/apply/123';
export const SECRET_USER = 'grants@example-org.test';
export const SECRET_PASS = 'pa55-Correct-Horse-9!';

export function portal(over: Partial<PortalRow> = {}): PortalRow {
  return {
    portal_key: 'example_portal',
    display_name: 'Example Portal',
    domains: ['portal.example.org'],
    approver_role: 'grants_lead',
    mode_ceiling: 'draft',
    terms_review_status: 'passed',
    deleted_at: null,
    ...over,
  };
}

export function site(over: Partial<SiteRow> = {}): SiteRow {
  return {
    id: SITE_ID,
    nonprofit_id: ORG,
    portal_key: 'example_portal',
    mode_ceiling: 'draft',
    credential_ref: CRED_REF,
    status: 'active',
    deleted_at: null,
    ...over,
  };
}

export function job(payload: Record<string, unknown>, over: Partial<PhilJob> = {}): PhilJob {
  return {
    id: JOB_ID,
    nonprofit_id: ORG,
    user_id: USER,
    job_type: 'browser_task',
    status: 'processing',
    payload,
    attempts: 1,
    max_attempts: 3,
    created_at: '2026-12-02T08:00:00.000Z',
    ...over,
  };
}

export function ctxFor(j: PhilJob): PhilJobContext {
  return {
    job: j,
    signal: new AbortController().signal,
    reportProgress: () => Promise.resolve(true),
    now: () => new Date('2026-12-02T08:00:05.000Z'),
  };
}

export class FakeStore implements BrowserTaskStore {
  sites = new Map<string, SiteRow>();
  portals = new Map<string, PortalRow>();
  workItems = new Map<string, WorkItemRow & { insert?: BrowserWorkItemInsert }>();
  steps: StepInsertRow[] = [];
  governed = new Map<
    string,
    Omit<GovernedDraftInsert, 'status'> & { id: string; settled?: DraftSettlement; status: string }
  >();
  memory: MemoryCandidateInsert[] = [];
  notices: BrowserNotice[] = [];
  executedItems: { id: string; note: string }[] = [];
  failGoverned = false;
  failSteps = false;

  loadSite(nonprofitId: string, siteId: string) {
    const row = this.sites.get(siteId);
    return Promise.resolve(row && row.nonprofit_id === nonprofitId ? row : null);
  }
  loadPortal(key: string) {
    return Promise.resolve(this.portals.get(key) ?? null);
  }
  loadWorkItem(nonprofitId: string, id: string) {
    const row = this.workItems.get(id);
    return Promise.resolve(row && row.nonprofit_id === nonprofitId ? row : null);
  }
  insertWorkItem(row: BrowserWorkItemInsert) {
    if (this.workItems.has(row.id)) return Promise.resolve('exists' as const);
    this.workItems.set(row.id, {
      id: row.id,
      nonprofit_id: row.nonprofit_id,
      status: row.status,
      draft_action: row.draft_action,
      approved_by: null,
      approved_at: null,
      approval_route: row.approval_route,
      decided_out_of_route: false,
      insert: row,
    });
    return Promise.resolve('created' as const);
  }
  markDraftExecuted(_np: string, id: string, _at: string, note: string) {
    const row = this.workItems.get(id);
    if (row && row.status === 'approved') row.status = 'executed';
    this.executedItems.push({ id, note });
    return Promise.resolve();
  }
  insertSteps(rows: StepInsertRow[]) {
    if (this.failSteps)
      return Promise.reject(new Error('phil_browser_steps write or read failed: 42P01'));
    this.steps.push(...rows);
    return Promise.resolve(rows.length);
  }
  recordDraftAction(row: GovernedDraftInsert) {
    if (this.failGoverned) {
      return Promise.reject(new Error('governed_actions write or read failed: 23514'));
    }
    const existing = this.governed.get(row.idempotency_key);
    if (existing) return Promise.resolve({ id: existing.id, status: existing.status });
    const id = `ga-${this.governed.size + 1}`;
    this.governed.set(row.idempotency_key, { ...row, id, status: 'approved' });
    return Promise.resolve({ id, status: 'approved' });
  }
  settleDraftAction(id: string, settlement: DraftSettlement) {
    for (const row of this.governed.values()) {
      if (row.id === id && row.status === 'approved') {
        row.status = settlement.status;
        row.settled = settlement;
      }
    }
    return Promise.resolve();
  }
  insertMemoryCandidates(rows: MemoryCandidateInsert[]) {
    this.memory.push(...rows);
    return Promise.resolve(rows.length);
  }
  insertNotice(_np: string, notice: BrowserNotice) {
    this.notices.push(notice);
    return Promise.resolve(`notice-${this.notices.length}`);
  }
}

export interface Harness {
  deps: BrowserTaskDeps;
  store: FakeStore;
  requests: RunnerRequest[];
  logs: string[];
  delivered: string[];
  metered: number;
}

export function harness(
  respond: (req: RunnerRequest) => Promise<RunnerResponse> | RunnerResponse,
  over: Partial<BrowserTaskDeps> = {},
): Harness {
  const store = new FakeStore();
  store.sites.set(SITE_ID, site());
  store.portals.set('example_portal', portal());
  const h: Harness = {
    deps: {} as BrowserTaskDeps,
    store,
    requests: [],
    logs: [],
    delivered: [],
    metered: 0,
  };
  h.deps = {
    enabled: () => true,
    store,
    resolveRoute: () =>
      Promise.resolve({
        kind: 'routed',
        approverProfileId: APPROVER,
        escalationAt: '2026-12-04T08:00:05.000Z',
        approvalRoute: {
          approverProfileId: APPROVER,
          approverTeamMemberId: 'tm-approver',
          via: 'capability_route',
        },
      }),
    meter: () => {
      h.metered += 1;
      return Promise.resolve({ allowed: true });
    },
    resolveCredential: () =>
      Promise.resolve({ ok: true, credential: { username: SECRET_USER, password: SECRET_PASS } }),
    runner: async (req) => {
      h.requests.push(req);
      return await respond(req);
    },
    deliverNotice: (_np, _u, id) => {
      h.delivered.push(id);
      return Promise.resolve();
    },
    newSessionId: () => SESSION_ID,
    itemIdFor: uuidFromKey,
    hash: (value) => Promise.resolve(`hash:${JSON.stringify(value).length}`),
    log: (event, fields) => h.logs.push(JSON.stringify({ event, ...fields })),
    ...over,
  };
  return h;
}

export function response(over: Partial<RunnerResponse> = {}): RunnerResponse {
  return {
    status: 'done',
    answer: null,
    steps: [
      {
        step_no: 1,
        action: 'navigate',
        target_role: null,
        target_name: null,
        url: START_URL,
        outcome: 'ok',
        refusal_reason: null,
        screenshot_key: 'screenshots/org-browser-g4/s1.png',
        model_call_id: 'call-1',
      },
    ],
    droppedSteps: 0,
    handoff: null,
    usage: { input_tokens: 10, output_tokens: 5 },
    ...over,
  };
}
