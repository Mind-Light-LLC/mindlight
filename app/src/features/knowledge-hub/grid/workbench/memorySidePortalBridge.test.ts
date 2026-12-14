import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const philMocks = vi.hoisted(() => ({
  openSidePortal: vi.fn(),
}));

vi.mock('@features/phil', () => ({
  openSidePortal: philMocks.openSidePortal,
}));

import {
  MEMORY_PORTAL_ACCENT_HEX,
  MEMORY_WORKBENCH_SLOT_ID,
  buildEvidenceCsv,
  buildGovernanceRulesBriefDraft,
  buildMemoryDigestDraft,
  buildModuleAskPhilDraft,
  downloadEvidenceCsv,
  openMemorySidePortalDraft,
} from './memorySidePortalBridge';

const NOW = new Date('2026-11-16T12:00:00Z');

describe('memorySidePortalBridge', () => {
  beforeEach(() => {
    philMocks.openSidePortal.mockReset();
    document.getElementById(MEMORY_WORKBENCH_SLOT_ID)?.remove();
  });

  afterEach(() => {
    document.getElementById(MEMORY_WORKBENCH_SLOT_ID)?.remove();
    vi.restoreAllMocks();
  });

  it('opens live_draft in Side Portal with Memory accent and closes popup only when workbench slot is absent', () => {
    const closePopup = vi.fn();
    const base = buildMemoryDigestDraft({
      candidates: [{ id: 'c-1', content: 'Youth stipends increased.' }],
      savedFacts: ['EIN verified on IRS letter.'],
      orgName: 'Harbor Civic Arts',
    });

    const resolved = openMemorySidePortalDraft(base, closePopup);
    expect(resolved.domainLabel).toBe('Memory');
    expect(resolved.accentHex).toBe(MEMORY_PORTAL_ACCENT_HEX);
    expect(philMocks.openSidePortal).toHaveBeenCalledWith({
      action: 'open',
      tab: 'live_draft',
      liveDraft: expect.objectContaining({
        id: 'memory-confirm-digest',
        domainLabel: 'Memory',
        accentHex: '#52525b',
        artifactKind: 'workspace-draft',
      }),
    });
    expect(closePopup).toHaveBeenCalledTimes(1);

    const slot = document.createElement('div');
    slot.id = MEMORY_WORKBENCH_SLOT_ID;
    document.body.appendChild(slot);

    const closeWhenDocked = vi.fn();
    openMemorySidePortalDraft(base, closeWhenDocked);
    expect(closeWhenDocked).not.toHaveBeenCalled();
  });

  it('builds grounded Ask Phil and Governance Rules payloads', () => {
    const askDraft = buildModuleAskPhilDraft({
      cardKey: 'yearly',
      cardTitle: 'Yearly numbers',
      org: {
        name: 'Harbor Civic Arts',
        mission_statement: 'Creative youth fellowships.',
        annual_revenue: 900000,
        fiscal_year: 2025,
      },
      programs: [{ name: 'Harbor Stage', status: 'active', updatedAt: null }],
      team: [{ full_name: 'Rosa Tran', role: 'board_member' }],
      now: NOW,
    });
    expect(askDraft.kind).toBe('donor_brief');
    expect(askDraft.artifactKind).toBe('workspace-draft');
    expect(askDraft.fallbackBody).toContain('$900,000');
    expect(askDraft.fallbackBody).toContain('Harbor Stage');

    const emptyAsk = buildModuleAskPhilDraft({
      cardKey: 'who',
      cardTitle: 'Who we are',
      now: NOW,
    });
    expect(emptyAsk.fallbackBody).toContain('No verified values are recorded');

    const rulesDraft = buildGovernanceRulesBriefDraft({
      workingRules: [
        { id: 'r-1', content: 'Say neighbors, not clients.' },
        { id: 'r-2', content: 'Never store SSNs.' },
      ],
      routingRules: [{ key: 'grant_reports', text: 'Approver: Ana Ruiz' }],
      pausedIds: new Set(['r-2']),
    });
    expect(rulesDraft.kind).toBe('donor_brief');
    expect(rulesDraft.artifactKind).toBe('workspace-draft');
    expect(rulesDraft.fallbackBody).toContain('Say neighbors, not clients.');
    expect(rulesDraft.fallbackBody).toContain('[Paused] Never store SSNs.');
  });

  it('escapes CSV formulas and quotes and triggers browser CSV download', () => {
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-csv');
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    const csv = downloadEvidenceCsv(
      'memory-funding-summary.csv',
      ['Item', 'Detail', 'Source'],
      [
        ['Harbor Seed Grant', 'awarded, "FY26"', 'From Grants'],
        ['=SUM(A1)', 'Formula guard', 'Pinned'],
      ],
    );

    expect(csv).toBe(
      [
        'Item,Detail,Source',
        'Harbor Seed Grant,"awarded, ""FY26""",From Grants',
        "'=SUM(A1),Formula guard,Pinned",
      ].join('\n'),
    );
    expect(buildEvidenceCsv(['A', 'B', 'C'], [])).toBe('A,B,C');
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeUrl).toHaveBeenCalledWith('blob:test-csv');
  });
});
