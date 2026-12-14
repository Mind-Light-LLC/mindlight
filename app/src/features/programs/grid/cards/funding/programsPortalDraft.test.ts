import { afterEach, describe, expect, it, vi } from 'vitest';

const portal = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock('@features/phil', () => ({
  openSidePortal: (...args: unknown[]) => portal.open(...args),
}));

import {
  PROGRAMS_TEAL_HEX,
  buildPortfolioMatrixCsv,
  launchProgramsSidePortal,
  triggerCsvDownload,
} from './programsPortalDraft';

afterEach(() => {
  portal.open.mockReset();
  document.getElementById('ml-side-portal-card-workbench-slot')?.remove();
  vi.restoreAllMocks();
});

describe('programsPortalDraft', () => {
  it('opens Side Portal with Programs teal defaults and closes popup when no workbench slot exists', () => {
    const closePopup = vi.fn();
    const sent = launchProgramsSidePortal(
      {
        id: 'draft-1',
        kind: 'donor_brief',
        artifactKind: 'program-story',
        title: 'Portfolio Review',
        subject: 'Executive Portfolio Review',
        fallbackBody: 'Grounded summary.',
        prompt: 'Write a review.',
        citations: ['Program record: Food Pantry'],
        autoStream: true,
      },
      closePopup,
    );

    expect(sent.domainLabel).toBe('Programs');
    expect(sent.accentHex).toBe(PROGRAMS_TEAL_HEX);
    expect(portal.open).toHaveBeenCalledWith({
      action: 'open',
      tab: 'live_draft',
      liveDraft: expect.objectContaining({
        id: 'draft-1',
        domainLabel: 'Programs',
        accentHex: '#0d9488',
        artifactKind: 'program-story',
      }),
    });
    expect(closePopup).toHaveBeenCalledTimes(1);
  });

  it('keeps popup open when ml-side-portal-card-workbench-slot is mounted in the document', () => {
    const slot = document.createElement('div');
    slot.id = 'ml-side-portal-card-workbench-slot';
    document.body.appendChild(slot);

    const closePopup = vi.fn();
    launchProgramsSidePortal(
      {
        id: 'draft-2',
        kind: 'stewardship_note',
        artifactKind: 'funder-report',
        domainLabel: 'Programs',
        accentHex: '#0d9488',
        eyebrowLabel: 'Funder Progress',
        bodyLabel: 'Progress Report',
        title: 'CalFood Progress',
        subject: 'Q3 Progress Report',
        fallbackBody: 'Verified counts.',
        prompt: 'Draft report.',
        citations: ['Award: CalFood'],
        autoStream: true,
      },
      closePopup,
    );

    expect(portal.open).toHaveBeenCalledTimes(1);
    expect(closePopup).not.toHaveBeenCalled();
  });

  it('formats RFC-4180 CSV rows with escaped quotes and commas and triggers blob download', () => {
    const csv = buildPortfolioMatrixCsv([
      {
        programName: 'Food Pantry, West " Annex"',
        status: 'active',
        healthLabel: 'On track',
        budgetUsd: 85000,
        spend90dUsd: 52000,
        participants: 150,
        costPerParticipantUsd: 567,
        grantCoveragePct: 40,
        outcomeSummary: '40% grant covered, 1 campaign',
      },
      {
        programName: 'Housing Navigation',
        status: 'planning',
        healthLabel: 'Needs budget',
        budgetUsd: null,
        spend90dUsd: null,
        participants: null,
        costPerParticipantUsd: null,
        grantCoveragePct: null,
        outcomeSummary: 'No budget on record',
      },
    ]);

    const lines = csv.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('Program,Status,Health,Budget (USD)');
    expect(lines[1]).toContain('"Food Pantry, West "" Annex"""');
    expect(lines[2]).toBe('Housing Navigation,planning,Needs budget,,,,,,No budget on record');

    const createUrl = vi.fn(() => 'blob:mock-csv');
    const revokeUrl = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createUrl, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeUrl, configurable: true });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    expect(triggerCsvDownload('portfolio.csv', csv)).toBe(true);
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeUrl).toHaveBeenCalledWith('blob:mock-csv');
  });
});
