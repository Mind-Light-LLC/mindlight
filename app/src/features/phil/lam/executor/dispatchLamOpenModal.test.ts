// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  PHIL_LAUNCH_INTEGRATION_EVENT,
  PHIL_UI_ACTION_EVENT,
  consumePhilUiActionHandoff,
} from '../../runtime/philUiActionBus';
import {
  dispatchLamOpenModal,
  dispatchSafePhilUiLauncher,
  extractSafePhilUiLaunchers,
  parseSafePhilUiLauncher,
} from './dispatchLamOpenModal';

describe('dispatchLamOpenModal and safe UI launcher helpers', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('dispatches program_work_builder onto philUiActionBus as open_creation_flow', async () => {
    const events: unknown[] = [];
    const onUiAction = (e: Event) => events.push((e as CustomEvent<unknown>).detail);
    window.addEventListener(PHIL_UI_ACTION_EVENT, onUiAction);

    try {
      const ok = await dispatchLamOpenModal(
        'program_work_builder',
        { prefill: { name: 'Youth Mentoring' } },
        'Start a new program',
      );
      expect(ok).toBe(true);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        action: {
          type: 'open_creation_flow',
          entityKind: 'program',
          presentation: 'modal',
          prefill: { name: 'Youth Mentoring' },
          label: 'Start a new program',
        },
      });
      const stored = consumePhilUiActionHandoff(
        (a) => a.type === 'open_creation_flow' && a.entityKind === 'program',
      );
      expect(stored).not.toBeNull();
    } finally {
      window.removeEventListener(PHIL_UI_ACTION_EVENT, onUiAction);
    }
  });

  it('dispatches domain_intake for team invites, events, and integrations while respecting canNavigate', async () => {
    const events: unknown[] = [];
    const launchEvents: unknown[] = [];
    const onUiAction = (e: Event) => events.push((e as CustomEvent<unknown>).detail);
    const onLaunch = (e: Event) => {
      const detail = (e as CustomEvent<{ handled?: boolean }>).detail;
      detail.handled = true;
      launchEvents.push(detail);
    };
    window.addEventListener(PHIL_UI_ACTION_EVENT, onUiAction);
    window.addEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onLaunch);

    try {
      const blocked = await dispatchLamOpenModal(
        'domain_intake',
        { domainKey: 'team', email: 'alex@mindlight.studio' },
        'Invite teammate',
        { canNavigate: (tab) => tab === 'grants' },
      );
      expect(blocked).toBe(false);
      expect(events).toHaveLength(0);

      const teamOk = await dispatchLamOpenModal(
        'domain_intake',
        { domainKey: 'team', prefill: { email: 'alex@mindlight.studio' } },
        'Invite teammate',
      );
      expect(teamOk).toBe(true);
      expect(events[0]).toMatchObject({
        action: {
          type: 'open_team_invite',
          prefill: { email: 'alex@mindlight.studio' },
        },
      });

      const integrationOk = await dispatchLamOpenModal(
        'domain_intake',
        { provider: 'quickbooks', label: 'Connect QuickBooks' },
        'Connect QuickBooks',
      );
      expect(integrationOk).toBe(true);
      expect(launchEvents).toHaveLength(1);
      expect(launchEvents[0]).toMatchObject({ provider: 'quickbooks' });
    } finally {
      window.removeEventListener(PHIL_UI_ACTION_EVENT, onUiAction);
      window.removeEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onLaunch);
    }
  });

  it('extracts deduplicated non-blocked safe UI launchers from turn payloads and cards', async () => {
    expect(
      parseSafePhilUiLauncher({
        type: 'open_team_invite',
        label: 'Blocked invite',
        prefill: {},
        gate: { availability: 'blocked', reasonText: 'Admin required' },
      }),
    ).toBeNull();

    const launchers = extractSafePhilUiLaunchers(
      {
        uiActions: [
          {
            type: 'open_creation_flow',
            label: 'Create gala event',
            entityKind: 'event',
            presentation: 'modal',
            prefill: { title: 'Spring Gala' },
          },
          {
            type: 'seed_followup',
            label: 'Ask next',
            prompt: 'Tell me more',
            submit: true,
          },
        ],
      },
      [
        {
          data: {
            uiAction: {
              type: 'open_creation_flow',
              label: 'Create gala event',
              entityKind: 'event',
              presentation: 'modal',
              prefill: { title: 'Spring Gala' },
            },
          },
        },
        {
          data: {
            uiAction: {
              type: 'open_integration_connect',
              label: 'Connect Stripe',
              provider: 'stripe',
            },
          },
        },
      ],
    );

    expect(launchers).toHaveLength(2);
    expect(launchers[0]?.type).toBe('open_creation_flow');
    expect(launchers[1]?.type).toBe('open_integration_connect');

    const blockedByTab = await dispatchSafePhilUiLauncher(launchers[0]!, {
      canNavigate: () => false,
    });
    expect(blockedByTab).toBe(false);
  });
});
