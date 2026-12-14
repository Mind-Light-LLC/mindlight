import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPEN_SIDE_PORTAL_EVENT, type OpenSidePortalDetail } from '@features/phil';
import { deadlinesCard } from '../cards/deadlines/deadlinesCard';
import type { EnrichedApplicationRow } from '../../workspace-v2/portfolio/applicationDisplay';
import { formatCompactAmount } from '../../workspace-v2/portfolio/statusModel';
import {
  buildGrantAskPhilDraft,
  buildGrantCitations,
  openGrantSidePortalDraft,
} from './grantSidePortalBridge';

afterEach(() => {
  document.getElementById('ml-side-portal-card-workbench-slot')?.remove();
});

describe('grantSidePortalBridge', () => {
  it('opens WorkspaceSidePortal on live_draft with Grants domain and #9b59b6 accent, closing popup when slot is absent', () => {
    const events: OpenSidePortalDetail[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent<OpenSidePortalDetail>).detail);
    };
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, listener);
    const closePopup = vi.fn();

    try {
      const result = openGrantSidePortalDraft(
        {
          id: 'grant-test-1',
          kind: 'donor_brief',
          artifactKind: 'grant-section',
          eyebrowLabel: 'Grant Deadline Prep',
          title: 'Alder Creek Prep',
          subject: 'Prep: Alder Creek',
          fallbackBody: 'Grounded fallback',
          prompt: 'Draft prep brief',
          citations: ['Grant record: Alder Creek'],
          autoStream: true,
        },
        closePopup,
      );

      expect(result.domainLabel).toBe('Grants');
      expect(result.accentHex).toBe('#9b59b6');
      expect(closePopup).toHaveBeenCalledTimes(1);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        action: 'open',
        tab: 'live_draft',
        liveDraft: {
          id: 'grant-test-1',
          domainLabel: 'Grants',
          accentHex: '#9b59b6',
          artifactKind: 'grant-section',
          eyebrowLabel: 'Grant Deadline Prep',
        },
      });
    } finally {
      window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, listener);
    }
  });

  it('keeps the card popup open when #ml-side-portal-card-workbench-slot is mounted', () => {
    const slot = document.createElement('div');
    slot.id = 'ml-side-portal-card-workbench-slot';
    document.body.appendChild(slot);
    const closePopup = vi.fn();

    openGrantSidePortalDraft(
      {
        id: 'grant-test-slot',
        kind: 'stewardship_note',
        artifactKind: 'grant-section',
        title: 'Cover Note',
        subject: 'Submission',
        fallbackBody: 'Body',
        prompt: 'Prompt',
        citations: [],
        autoStream: true,
      },
      closePopup,
    );

    expect(closePopup).not.toHaveBeenCalled();
  });

  it('builds grounded citations and Ask Phil briefs from recorded grant rows', () => {
    const now = new Date('2026-11-24T00:00:00Z');
    const row = {
      id: 'app-1',
      status: 'in_progress',
      amount_requested: 125_000,
      reminder_date: '2026-12-04',
      phil_drafted_at: '2026-11-20T00:00:00Z',
      match_reasons: ['California community youth focus'],
      question_answers: { q1: 'Drafted answer', q2: '' },
      grant_opportunity: {
        title: 'Youth Resilience Grant',
        funder_name: 'Bay Area Civic Fund',
        deadline: '2026-12-10',
      },
    } as unknown as EnrichedApplicationRow;

    const citations = buildGrantCitations(row, ['Milestone: Budget lock'], now);
    expect(citations).toEqual([
      'Grant record: Youth Resilience Grant (Bay Area Civic Fund)',
      'Pipeline stage: Drafting',
      'Recorded deadline: 10 days left',
      `Requested amount: ${formatCompactAmount(125_000)}`,
      'Drafted sections: 1 of 2',
      'Recorded fit signal: California community youth focus',
      'Milestone: Budget lock',
    ]);

    const askDraft = buildGrantAskPhilDraft(
      deadlinesCard,
      {
        applications: [row],
        milestones: [
          {
            id: 'ms-1',
            nonprofit_id: 'np-1',
            application_id: 'app-1',
            title: 'Board sign-off',
            description: null,
            due_date: '2026-12-01',
            owner_profile_id: null,
            status: 'pending',
            source: 'human',
            work_item_id: null,
            sort_order: 0,
            created_by: null,
            created_at: '2026-11-01T00:00:00Z',
            updated_at: '2026-11-01T00:00:00Z',
          },
        ],
      },
      now,
    );
    expect(askDraft.id).toBe('grants-ask-phil-deadlines');
    expect(askDraft.kind).toBe('donor_brief');
    expect(askDraft.artifactKind).toBe('grant-section');
    expect(askDraft.fallbackBody).toContain('Youth Resilience Grant (Bay Area Civic Fund)');
    expect(askDraft.citations).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Sign-off queue: 1 Phil draft(s)'),
        expect.stringContaining('Open grant milestones: 1 active item(s)'),
      ]),
    );
  });
});
