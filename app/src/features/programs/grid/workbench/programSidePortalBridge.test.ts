import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineCard, type CardModule } from '@features/widgets';
import { programsPageFixture } from '../data/programsPageFixture';

const openSidePortalMock = vi.hoisted(() => vi.fn());
vi.mock('@features/phil', () => ({
  openSidePortal: (...args: unknown[]) => openSidePortalMock(...args),
}));

import { buildProgramCardBriefDraft, openProgramSidePortalDraft } from './programSidePortalBridge';

const sampleModule: CardModule = {
  card: defineCard({
    key: 'enrolled',
    title: 'People enrolled',
    page: 'programs',
    group: 'programs',
    hasSummaryFace: true,
    size: 'fixed',
  }),
  icon: () => null,
  popup: { size: 'wide', sentence: 'Enrolled roster.', source: 'Program enrollments.' },
  useCardState: () => ({ status: 'ready' }),
  stencil: { kind: 'figure', useModel: () => ({ value: { display: '0' }, line: '' }) },
  expanded: {
    kind: 'dossier-split',
    useModel: () => ({
      listTitle: 'People enrolled',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: '',
    }),
  },
};

afterEach(() => {
  openSidePortalMock.mockReset();
  document.getElementById('ml-side-portal-card-workbench-slot')?.remove();
});

describe('programSidePortalBridge', () => {
  it('opens live_draft with Programs domain, teal accent, and closes popup when no workbench slot exists', () => {
    const closePopup = vi.fn();
    const draft = openProgramSidePortalDraft(
      {
        id: 'checkin-1',
        kind: 'stewardship_note',
        artifactKind: 'program-story',
        title: 'Check-in · Maya Lin',
        subject: 'Checking in',
        fallbackBody: 'Hello Maya,',
        prompt: 'Draft a check-in note.',
        citations: ['Enrollment: Community Food Pantry'],
        autoStream: true,
      },
      closePopup,
    );

    expect(draft.domainLabel).toBe('Programs');
    expect(draft.accentHex).toBe('#0d9488');
    expect(openSidePortalMock).toHaveBeenCalledWith({
      action: 'open',
      tab: 'live_draft',
      liveDraft: expect.objectContaining({
        id: 'checkin-1',
        domainLabel: 'Programs',
        accentHex: '#0d9488',
        artifactKind: 'program-story',
      }),
    });
    expect(closePopup).toHaveBeenCalledTimes(1);
  });

  it('keeps the card popup open when ml-side-portal-card-workbench-slot is mounted in the DOM', () => {
    const slot = document.createElement('div');
    slot.id = 'ml-side-portal-card-workbench-slot';
    document.body.appendChild(slot);

    const closePopup = vi.fn();
    openProgramSidePortalDraft(
      {
        id: 'summary-1',
        kind: 'donor_brief',
        artifactKind: 'program-story',
        eyebrowLabel: 'Programs Delivery Read',
        bodyLabel: 'Service Summary',
        title: '30-Day Service Summary',
        subject: '30-Day Service Summary',
        fallbackBody: '57 people served.',
        prompt: 'Summarize 30-day delivery.',
        citations: ['30-day count: 57'],
        autoStream: true,
      },
      closePopup,
    );

    expect(openSidePortalMock).toHaveBeenCalledTimes(1);
    expect(closePopup).not.toHaveBeenCalled();
  });

  it('builds a grounded card brief from ProgramsPageData and handles empty program lists honestly', () => {
    const populated = buildProgramCardBriefDraft(
      sampleModule,
      programsPageFixture({
        activeEnrollment: { total: 42, byProgram: { 'prog-pantry': 42 } },
      }),
    );
    expect(populated.kind).toBe('donor_brief');
    expect(populated.artifactKind).toBe('program-story');
    expect(populated.bodyLabel).toBe('Program Brief');
    expect(populated.fallbackBody).toContain('42 people');
    expect(populated.citations).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Program directory: 4 programs'),
        expect.stringContaining('Active enrollment: 42 people'),
        expect.stringContaining('30-day service window: 57 people served'),
      ]),
    );

    const empty = buildProgramCardBriefDraft(
      sampleModule,
      programsPageFixture({
        programs: [],
        peopleServed: null,
        fieldReports: { proposals: [], count: 0, photographedCount: 0 },
      }),
    );
    expect(empty.fallbackBody).toContain('No programs are recorded yet');
    expect(empty.citations).toEqual([]);
  });
});
