import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPEN_SIDE_PORTAL_EVENT, type OpenSidePortalDetail } from '@features/phil';
import { waitingModule } from '../cards/attention/waitingCard';
import { homePageFixture } from '../data/homePageFixture';
import {
  HOME_PORTAL_ACCENT_HEX,
  HOME_PORTAL_DOMAIN_LABEL,
  PHIL_CARD_COMMAND_EVENT,
  SIDE_PORTAL_CARD_WORKBENCH_SLOT_ID,
  buildHomeExecutiveBriefDraft,
  openHomeSidePortalDraft,
  pinHomeStandingCard,
  type HomePhilCardCommandDetail,
  type HomeSidePortalDraftPayload,
} from './homeSidePortalBridge';

describe('homeSidePortalBridge', () => {
  afterEach(() => {
    document.getElementById(SIDE_PORTAL_CARD_WORKBENCH_SLOT_ID)?.remove();
  });

  it('stamps Home domainLabel and accentHex, opens live_draft, and closes popup when workbench slot is absent', () => {
    const events: OpenSidePortalDetail[] = [];
    const onOpen = (event: Event) => {
      events.push((event as CustomEvent<OpenSidePortalDetail>).detail);
    };
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, onOpen);
    const closePopup = vi.fn();

    try {
      const result = openHomeSidePortalDraft(
        {
          id: 'draft-1',
          kind: 'stewardship_note',
          artifactKind: 'workspace-draft',
          title: 'Review grant note',
          subject: 'Grant note',
          fallbackBody: 'Grounded fallback text.',
          prompt: 'Draft a short note.',
          citations: ['Record 1'],
          autoStream: false,
        },
        closePopup,
      );

      expect(result.domainLabel).toBe(HOME_PORTAL_DOMAIN_LABEL);
      expect(result.accentHex).toBe(HOME_PORTAL_ACCENT_HEX);
      expect(closePopup).toHaveBeenCalledTimes(1);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        action: 'open',
        tab: 'live_draft',
        liveDraft: expect.objectContaining({
          id: 'draft-1',
          domainLabel: 'Home',
          accentHex: '#52525b',
          artifactKind: 'workspace-draft',
        }),
      });
    } finally {
      window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, onOpen);
    }
  });

  it('keeps popup open when ml-side-portal-card-workbench-slot is mounted in the DOM', () => {
    const slot = document.createElement('div');
    slot.id = SIDE_PORTAL_CARD_WORKBENCH_SLOT_ID;
    document.body.appendChild(slot);
    const closePopup = vi.fn();

    const draft: HomeSidePortalDraftPayload = {
      id: 'draft-2',
      kind: 'donor_brief',
      artifactKind: 'workspace-draft',
      bodyLabel: 'Weekly Priorities Brief',
      title: 'Weekly Priorities Brief',
      subject: 'This week',
      fallbackBody: 'Grounded week brief.',
      prompt: 'Stream weekly priorities.',
      citations: ['Week window'],
      autoStream: true,
    };

    openHomeSidePortalDraft(draft, closePopup);
    expect(closePopup).not.toHaveBeenCalled();
  });

  it('dispatches ml-phil-card-command for pinning a standing Home card and ignores blank prompts', () => {
    const commands: HomePhilCardCommandDetail[] = [];
    const onCommand = (event: Event) => {
      commands.push((event as CustomEvent<HomePhilCardCommandDetail>).detail);
    };
    window.addEventListener(PHIL_CARD_COMMAND_EVENT, onCommand);

    try {
      expect(pinHomeStandingCard('   ')).toBe(false);
      expect(commands).toHaveLength(0);

      expect(pinHomeStandingCard('  Show grant deadlines due in 14 days  ')).toBe(true);
      expect(commands).toEqual([
        {
          action: 'create',
          page: 'home',
          prompt: 'Show grant deadlines due in 14 days',
        },
      ]);
    } finally {
      window.removeEventListener(PHIL_CARD_COMMAND_EVENT, onCommand);
    }
  });

  it('builds a grounded Home Executive Brief from live HomePageData and CardModule', () => {
    const now = new Date(2026, 10, 10, 9, 0);
    const data = homePageFixture(
      {
        week: {
          from: '2026-11-10',
          to: '2026-11-16',
          items: [
            {
              id: 'bill:b1',
              kind: 'bill',
              title: 'Pacific Printing',
              day: '2026-11-12',
              amount: 4200,
            },
          ],
        },
      },
      now,
    );

    const brief = buildHomeExecutiveBriefDraft(waitingModule, data);
    expect(brief.kind).toBe('donor_brief');
    expect(brief.artifactKind).toBe('workspace-draft');
    expect(brief.bodyLabel).toBe('Home Executive Brief');
    expect(brief.autoStream).toBe(true);
    expect(brief.fallbackBody).toContain('Waiting on you, everywhere');
    expect(brief.fallbackBody).toContain('Pacific Printing ($4,200)');
    expect(brief.citations.some((c) => c.includes('2026-11-10 to 2026-11-16'))).toBe(true);

    const emptyBrief = buildHomeExecutiveBriefDraft(waitingModule, homePageFixture({}, now));
    expect(emptyBrief.fallbackBody).toContain('Nothing due this week.');
  });
});
