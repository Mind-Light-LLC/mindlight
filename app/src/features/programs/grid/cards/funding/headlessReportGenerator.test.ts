import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrgAssertionRow } from '@api';
import { programsPageFixture } from '../../data/programsPageFixture';

const mocks = vi.hoisted(() => ({
  createProgramArtifact: vi.fn(),
  createOrgArtifact: vi.fn(),
  listOrgFacts: vi.fn(),
  executeAction: vi.fn(),
  streamChat: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    programsApi: {
      ...actual.programsApi,
      createArtifact: (...args: unknown[]) => mocks.createProgramArtifact(...args),
    },
    orgArtifactsApi: {
      ...actual.orgArtifactsApi,
      create: (...args: unknown[]) => mocks.createOrgArtifact(...args),
    },
    orgAssertionsApi: {
      ...actual.orgAssertionsApi,
      listOrgRecordFacts: (...args: unknown[]) => mocks.listOrgFacts(...args),
    },
    assistantActions: {
      ...actual.assistantActions,
      execute: (...args: unknown[]) => mocks.executeAction(...args),
    },
  };
});

vi.mock('@api/domains/intelligence/philChatNdjsonStream', () => ({
  fetchPhilChatNdjsonStream: (...args: unknown[]) => mocks.streamChat(...args),
}));

import {
  generateHeadlessFunderReport,
  resolveAwardRecipientEmail,
  summarizeFinancialAssertions,
} from './headlessReportGenerator';

afterEach(() => {
  vi.clearAllMocks();
});

function makeAssertion(overrides: Partial<OrgAssertionRow> = {}): OrgAssertionRow {
  return {
    id: 'assert-1',
    nonprofit_id: 'org-fixture',
    entity_domain: 'financials',
    field_key: 'financial_statement_fy2025',
    value_scalar: '420000',
    value_structured: {
      fiscal_year: 2025,
      source_kind: 'audited_financials',
      total_revenue: 420000,
      total_expenses: 390000,
      program_expenses: 315000,
      cash_and_equivalents: 85000,
    },
    valid_from: '2025-12-31',
    valid_to: null,
    recorded_at: '2026-03-15T00:00:00Z',
    source_system: 'audit_upload',
    provided_or_inferred: 'provided',
    verification_level: 'verified',
    superseded_by: null,
    supersession_reason: null,
    ...overrides,
  };
}

describe('headlessReportGenerator', () => {
  it('resolves recipient email from explicit input, award fields, or rejects invalid addresses', () => {
    expect(resolveAwardRecipientEmail(' officer@cdss.ca.gov ', null)).toBe('officer@cdss.ca.gov');
    expect(
      resolveAwardRecipientEmail('', {
        id: 'a1',
        title: 'CalFood',
        funder: 'CDSS',
        awardedAmount: 50000,
        funderEmail: 'grants@cdss.ca.gov',
      }),
    ).toBe('grants@cdss.ca.gov');
    expect(
      resolveAwardRecipientEmail(null, {
        id: 'a2',
        title: 'Youth Fund',
        funder: 'program@bayfund.org',
        awardedAmount: 20000,
      }),
    ).toBe('program@bayfund.org');
    expect(
      resolveAwardRecipientEmail('not-an-email', {
        id: 'a3',
        title: 'Award',
        funder: 'CDSS',
        awardedAmount: null,
      }),
    ).toBeNull();
  });

  it('summarizes structured FY statements, 990/budget kinds, and scalar financial assertions', () => {
    const summary = summarizeFinancialAssertions([
      makeAssertion(),
      makeAssertion({
        id: 'assert-990',
        field_key: 'financial_statement_fy2024',
        value_structured: { source_kind: 'form_990', total_revenue: '310000' },
      }),
      makeAssertion({
        id: 'assert-budget',
        field_key: 'board_budget_current',
        value_structured: { source_kind: 'board_budget', total_expenses: 250000 },
      }),
      makeAssertion({
        id: 'assert-scalar',
        field_key: 'operating_reserve_months',
        value_structured: null,
        value_scalar: '4.5 months verified',
      }),
      makeAssertion({ id: 'superseded', superseded_by: 'assert-new' }),
      makeAssertion({ id: 'identity-row', entity_domain: 'identity', field_key: 'ein' }),
    ]);

    expect(summary.lines).toEqual([
      'FY2025 Audited Financials: $420K revenue, $390K total expenses, $315K program expenses, $85K cash',
      'FY2024 IRS Form 990: $310K revenue',
      'Board-Approved Budget: $250K total expenses',
      'operating reserve months: 4.5 months verified',
    ]);
    expect(summary.citations).toHaveLength(4);
  });

  it('synthesizes headlessly, saves to programsApi and orgArtifactsApi, and stages Board mailer-send', async () => {
    mocks.listOrgFacts.mockResolvedValueOnce({ data: [makeAssertion()], error: null });
    mocks.streamChat.mockResolvedValueOnce({
      status: 'completed',
      message: {
        text: 'Community Food Pantry delivered 140 verified service events under CalFood.',
        citations: [
          'Grant ledger: CalFood award verified',
          { label: 'Intake system: 64 active enrollments' },
        ],
      },
    });
    mocks.createProgramArtifact.mockResolvedValueOnce({ data: { id: 'prog-art-9' }, error: null });
    mocks.createOrgArtifact.mockResolvedValueOnce({
      data: { id: 'org-art-9', version: 1 },
      error: null,
    });
    mocks.executeAction.mockResolvedValueOnce({
      success: true,
      data: { id: 'wi-funder-1' },
      message: 'Drafted mailer for approval.',
    });

    const data = programsPageFixture({
      activeEnrollment: { total: 80, byProgram: { 'prog-pantry': 64 } },
    });

    const res = await generateHeadlessFunderReport({
      data,
      selectedAward: {
        id: 'award-1',
        title: 'CalFood',
        funder: 'CDSS',
        awardedAmount: 50000,
        contactEmail: 'grants@cdss.ca.gov',
      },
      selectedProgram: data.programs[0],
      checkedHighlights: [{ id: 'h1', label: 'Households fed: 142 of 150', source: 'Intake log' }],
    });

    expect(res.saved).toBe(true);
    expect(res.usedFallback).toBe(false);
    expect(res.programArtifactId).toBe('prog-art-9');
    expect(res.orgArtifactId).toBe('org-art-9');
    expect(res.stagedDistribution).toBe(true);
    expect(res.workItemId).toBe('wi-funder-1');
    expect(res.sections.map((s) => s.heading)).toEqual([
      'Executive Summary',
      'Award & Financial Standing',
      'Verified Program Outcomes',
      'Provenance Citations',
    ]);
    expect(res.fullMarkdown).toContain('FY2025 Audited Financials');
    expect(res.citations).toContain('Grant ledger: CalFood award verified');
    expect(res.citations).toContain('Intake system: 64 active enrollments');

    expect(mocks.createProgramArtifact).toHaveBeenCalledWith(
      'org-fixture',
      'prog-pantry',
      expect.objectContaining({
        artifact_type: 'grant_report',
        visibility: 'funder',
      }),
    );
    expect(mocks.createOrgArtifact).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'org-fixture',
        kind: 'funder-report',
        title: 'Progress Report: CalFood (Community Food Pantry)',
      }),
    );
    expect(mocks.executeAction).toHaveBeenCalledWith(
      'mailer-send',
      expect.objectContaining({
        messages: [
          expect.objectContaining({
            to: 'grants@cdss.ca.gov',
            name: 'CDSS',
          }),
        ],
      }),
      'org-fixture',
      expect.objectContaining({ assistantKey: 'mailer' }),
    );
  });

  it('uses deterministic cited fallback when synthesis fails or abstains and skips mailer without email', async () => {
    mocks.listOrgFacts.mockRejectedValueOnce(new Error('offline'));
    mocks.streamChat.mockRejectedValueOnce(new Error('network error'));
    mocks.createProgramArtifact.mockResolvedValueOnce({ data: { id: 'prog-art-2' }, error: null });
    mocks.createOrgArtifact.mockResolvedValueOnce({
      data: { id: 'org-art-2', version: 2 },
      error: null,
    });

    const data = programsPageFixture({ peopleServed: null });
    const res = await generateHeadlessFunderReport({
      data,
      selectedAward: null,
      selectedProgram: data.programs[0],
      checkedHighlights: [],
      timeoutMs: 50,
    });

    expect(res.saved).toBe(true);
    expect(res.usedFallback).toBe(true);
    expect(res.version).toBe(2);
    expect(res.stagedDistribution).toBe(false);
    expect(mocks.executeAction).not.toHaveBeenCalled();
    expect(res.fullMarkdown).toContain('Dear Grant Program Officer');
  });

  it('handles abstained synthesis, missing nonprofitId, and dual persistence failure cleanly', async () => {
    const emptyOrg = programsPageFixture({ nonprofitId: '' });
    const failedEmpty = await generateHeadlessFunderReport({
      data: emptyOrg,
      selectedAward: null,
      selectedProgram: null,
      checkedHighlights: [],
    });
    expect(failedEmpty.saved).toBe(false);
    expect(failedEmpty.usedFallback).toBe(true);
    expect(failedEmpty.errorMessage).toMatch(/Could not save funder progress report/i);

    mocks.listOrgFacts.mockResolvedValueOnce({ data: [], error: null });
    mocks.streamChat.mockResolvedValueOnce({
      status: 'completed',
      abstained: true,
      message: { text: 'Cannot verify' },
    });
    mocks.createProgramArtifact.mockResolvedValueOnce({
      data: null,
      error: { message: 'write denied' },
    });
    mocks.createOrgArtifact.mockResolvedValueOnce({
      data: null,
      error: { message: 'write denied' },
    });

    const data = programsPageFixture();
    const failed = await generateHeadlessFunderReport({
      data,
      selectedAward: { id: 'a1', title: 'CalFood', funder: 'CDSS', awardedAmount: 50000 },
      selectedProgram: data.programs[0],
      checkedHighlights: [],
      recipientEmail: 'officer@cdss.ca.gov',
    });
    expect(failed.saved).toBe(false);
    expect(failed.usedFallback).toBe(true);
    expect(mocks.executeAction).not.toHaveBeenCalled();
  });
});
