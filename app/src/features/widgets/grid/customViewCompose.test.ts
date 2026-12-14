import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  invoke: vi.fn(),
  listOrgFeatureFlags: vi.fn(),
  getNonprofitById: vi.fn(),
  listInstalledForPage: vi.fn(),
  publishSharedTemplate: vi.fn(),
}));
vi.mock('@api/client', () => ({ api: { supabase: { functions: { invoke: h.invoke } } } }));
vi.mock('@api/domains/nonprofits', () => ({ getNonprofitById: h.getNonprofitById }));
vi.mock('@api/domains/orgFeatureFlags', () => ({ listOrgFeatureFlags: h.listOrgFeatureFlags }));
vi.mock('@api/domains/widgets/viewCardsApi', () => ({
  viewCardsApi: {
    listInstalledForPage: h.listInstalledForPage,
    publishSharedTemplate: h.publishSharedTemplate,
  },
}));

import {
  composeWidgetProposal,
  composeWidgetView,
  hydrateCustomViewPage,
  precheckDraftPrompt,
  toggleInstalledCardShare,
} from './customViewCompose';

const OWNER = { tier: 0, role: 'owner' } as const;

describe('customViewCompose', () => {
  beforeEach(() => vi.clearAllMocks());

  it('allows owner summary prompts and blocks volunteer sensitive prompts in precheck', () => {
    expect(
      precheckDraftPrompt('Top donor giving summary', 'donors', OWNER).errorMessage,
    ).toBeNull();
    const denied = precheckDraftPrompt('Show payroll salaries', 'financials', {
      tier: 5,
      role: 'volunteer',
    });
    expect(denied.errorMessage).toContain("Can't create card");
  });

  it('maps widgets_off compose errors and normalizes valid proposals', async () => {
    h.invoke.mockResolvedValueOnce({ data: { ok: false, error: 'widgets_off' }, error: null });
    const off = await composeWidgetView('org-1', 'donors', 'Donors', OWNER);
    expect(off.errorMessage).toBe('Custom cards are not enabled for this organization yet.');
    const desc = {
      version: 1,
      kind: 'view',
      title: 'Top donors',
      dataset: 'donations_ledger',
      mark: 'rings',
      detailLevel: 'summary',
      span: 'standard',
    };
    h.invoke.mockResolvedValueOnce({ data: { ok: true, descriptor: desc }, error: null });
    const ok = await composeWidgetView('org-1', 'donors', 'Top donors', OWNER);
    expect(ok.errorMessage).toBeNull();
    expect(ok.descriptor).toMatchObject({
      title: 'Top donors',
      mark: 'rings',
      dataset: 'donations_ledger',
    });

    const badPair = {
      version: 1,
      kind: 'view',
      title: 'Stewardship pulse',
      dataset: 'donor_stewardship',
      mark: 'battery',
      detailLevel: 'summary',
      span: 'standard',
    };
    h.invoke.mockResolvedValueOnce({ data: { ok: true, descriptor: badPair }, error: null });
    const coerced = await composeWidgetView('org-1', 'donors', 'Stewardship pulse', OWNER);
    expect(coerced.errorMessage).toBeNull();
    expect(coerced.descriptor?.mark).toBe('funnel');
  });

  it('unwraps FunctionsHttpError Response JSON payloads for 401 and 403 responses', async () => {
    h.invoke.mockResolvedValueOnce({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        }),
      },
    });
    const authErr = await composeWidgetView('org-1', 'financials', 'Monthly cash flow', OWNER);
    expect(authErr.errorMessage).toBe('Sign in again to draft a card with Phil.');

    h.invoke.mockResolvedValueOnce({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: new Response(
          JSON.stringify({
            ok: false,
            error: 'role_no_access',
            title: "Can't create card: no access to Donor Giving",
            detail: 'Ask an admin if your team needs a shared view.',
          }),
          { status: 403, headers: { 'content-type': 'application/json' } },
        ),
      },
    });
    const roleErr = await composeWidgetView('org-1', 'donors', 'Top donors', OWNER);
    expect(roleErr.errorMessage).toBe(
      "Can't create card: no access to Donor Giving. Ask an admin if your team needs a shared view.",
    );

    h.invoke.mockResolvedValueOnce({
      data: null,
      error: { message: 'Edge Function returned a non-2xx status code' },
    });
    const fallbackErr = await composeWidgetView('org-1', 'financials', 'Monthly cash flow', OWNER);
    expect(fallbackErr.errorMessage).toBe(
      'Phil could not reach the card builder right now. Please try again.',
    );
  });

  it('blocks non-lead viewers from toggling public template sharing', async () => {
    expect(
      await toggleInstalledCardShare({ tier: 3, role: 'staff' }, 'org-1', 'tpl-1', true),
    ).toContain('lead');
    expect(h.publishSharedTemplate).not.toHaveBeenCalled();
  });

  it('hydrates buildEnabled as on by default, honors enabled = false, and fails closed on read errors', async () => {
    h.getNonprofitById.mockResolvedValue({ verification_status: 'fully_verified' });
    h.listInstalledForPage.mockResolvedValue({ data: [], error: null });

    h.listOrgFeatureFlags.mockResolvedValueOnce({ data: [], error: null });
    const defaultOn = await hydrateCustomViewPage('org-1', 'donors', null);
    expect(defaultOn.buildEnabled).toBe(true);
    expect(defaultOn.orgVerified).toBe(true);

    h.listOrgFeatureFlags.mockResolvedValueOnce({
      data: [{ flag_key: 'cards.build_with_phil', enabled: false }],
      error: null,
    });
    const killed = await hydrateCustomViewPage('org-1', 'donors', null);
    expect(killed.buildEnabled).toBe(false);

    h.listOrgFeatureFlags.mockResolvedValueOnce({
      data: [],
      error: new Error('permission denied'),
    });
    const failed = await hydrateCustomViewPage('org-1', 'donors', null);
    expect(failed.buildEnabled).toBe(false);
  });

  it('supports kind: auto returning task/view proposals and enforces role clearance', async () => {
    const task = {
      version: 1,
      kind: 'task',
      title: 'Grant check',
      tab: 'grants',
      trigger: { schedule: '0 9 * * 1' },
      defaultLevel: 'suggest',
      units: 1,
      summary: 'Drafts a reminder list.',
      reads: ['grants.deadlines'],
      actions: ['draft_grant_reminder'],
      forbids: ['send_email'],
    };
    const prov = {
      provider: 'openai',
      modelId: 'gpt-4o-mini',
      promptSha256: 'b'.repeat(64),
      proposedAt: '2026-11-16T00:00:00Z',
    };
    h.invoke.mockResolvedValueOnce({
      data: { ok: true, descriptor: task, provenance: prov },
      error: null,
    });
    const t = await composeWidgetProposal('org-1', 'grants', 'Check deadlines', OWNER);
    expect(h.invoke).toHaveBeenCalledWith('widget-compose', {
      body: { nonprofitId: 'org-1', tab: 'grants', kind: 'auto', prompt: 'Check deadlines' },
    });
    expect(t.ok && t.kind === 'task' ? t.explanation : null).toBe('Drafts a reminder list.');

    h.invoke.mockResolvedValueOnce({
      data: {
        ok: true,
        kind: 'view',
        explanation: 'Shows monthly giving.',
        descriptor: {
          version: 1,
          kind: 'view',
          title: 'Monthly giving',
          dataset: 'donations_ledger',
          mark: 'bars',
          detailLevel: 'summary',
          span: 'standard',
          summary: 'Totals.',
        },
      },
      error: null,
    });
    const v = await composeWidgetProposal('org-1', 'donors', 'Monthly giving', OWNER);
    expect(v.ok && v.kind === 'view' ? v.explanation : null).toBe('Shows monthly giving.');

    h.invoke.mockResolvedValueOnce({
      data: {
        ok: true,
        kind: 'task',
        descriptor: {
          ...task,
          tab: 'financials',
          reads: ['payroll.salaries'],
          actions: ['summarize_payroll'],
        },
      },
      error: null,
    });
    const denied = await composeWidgetProposal('org-1', 'financials', 'Summarize payroll', {
      tier: 5,
      role: 'volunteer',
    });
    expect(denied.ok).toBe(false);
    expect('errorMessage' in denied ? denied.errorMessage : '').toContain("Can't create card");
  });

  it('enforces per-card safety-net RBAC policies in precheckDraftPrompt and composeWidgetProposal', async () => {
    expect(
      precheckDraftPrompt('Show assigned households case notes', 'programs', {
        tier: 4,
        role: 'case_manager',
      }).errorMessage,
    ).toContain('assigned caseworker');

    expect(
      precheckDraftPrompt('Show assigned households case notes', 'programs', {
        tier: 4,
        role: 'case_manager',
        assignedCaseAccess: true,
      }).errorMessage,
    ).toBeNull();

    expect(
      precheckDraftPrompt('Dual-approver disbursement release queue', 'financials', {
        tier: 2,
        role: 'finance',
      }).errorMessage,
    ).toContain('disbursement.dual_approve');

    expect(
      precheckDraftPrompt('Income verification evidence and paystubs', 'financials', {
        tier: 4,
        role: 'case_manager',
      }).errorMessage,
    ).toContain('verification.read_evidence');

    const auditorTask = await composeWidgetProposal(
      'org-1',
      'financials',
      'Create a task to flag disbursements',
      { tier: 2, role: 'auditor' },
      { kind: 'task' },
    );
    expect(auditorTask.ok).toBe(false);
    expect('errorMessage' in auditorTask ? auditorTask.errorMessage : '').toContain('read-only');
  });
});
