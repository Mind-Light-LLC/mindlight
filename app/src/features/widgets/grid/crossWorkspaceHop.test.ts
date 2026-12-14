import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cardSize as s, defineCard } from './cardSizes';
import {
  clearCrossWorkspaceHops,
  consumePendingWorkspaceArrival,
  defaultConnectedWorkspaceLinks,
  isCanonicalCardWorkbenchEnabled,
  navigateToConnectedWorkspaceCard,
  peekCrossWorkspaceHopForTarget,
  returnFromCrossWorkspaceHop,
} from './crossWorkspaceHop';

describe('crossWorkspaceHop', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    clearCrossWorkspaceHops();
    window.history.replaceState(null, '', '/dashboard');
  });

  afterEach(() => {
    clearCrossWorkspaceHops();
  });

  it('enables canonical card workbench on mind-light-test-nonprofit and preview keys while staying dark on customer orgs', () => {
    expect(isCanonicalCardWorkbenchEnabled('mind-light-test-nonprofit')).toBe(true);
    expect(isCanonicalCardWorkbenchEnabled('mind-light-test-nonprofit:cw:custom-1')).toBe(true);
    expect(isCanonicalCardWorkbenchEnabled('preview')).toBe(true);
    expect(isCanonicalCardWorkbenchEnabled('preview-pack')).toBe(true);
    expect(isCanonicalCardWorkbenchEnabled('customer-nonprofit-uuid')).toBe(false);
    expect(isCanonicalCardWorkbenchEnabled(undefined)).toBe(false);
    expect(isCanonicalCardWorkbenchEnabled('customer-nonprofit-uuid', true)).toBe(true);
    expect(isCanonicalCardWorkbenchEnabled('mind-light-test-nonprofit', false)).toBe(false);
  });

  it('pushes hop stack, writes pending arrival, dispatches tab navigation, and pops on return', () => {
    const uiActions: CustomEvent[] = [];
    const onUiAction = (event: Event) => uiActions.push(event as CustomEvent);
    window.addEventListener('phil-ui-action', onUiAction);

    navigateToConnectedWorkspaceCard({
      link: {
        id: 'prog-to-grants',
        targetPage: 'grants',
        targetCardKey: 'awards',
        workspaceLabel: 'Grants',
        detail: '2 Awards · $140,000',
        filter: { category: 'Youth Mentoring' },
      },
      fromCard: {
        page: 'programs',
        key: 'directory',
        title: 'Programs',
      },
    });

    expect(peekCrossWorkspaceHopForTarget('grants', 'awards')).toMatchObject({
      fromPage: 'programs',
      fromCardKey: 'directory',
      fromCardTitle: 'Programs',
      fromWorkspaceLabel: 'Programs',
      targetPage: 'grants',
      targetCardKey: 'awards',
      filter: { category: 'Youth Mentoring' },
    });

    expect(consumePendingWorkspaceArrival('programs')).toBeNull();
    expect(consumePendingWorkspaceArrival('grants')).toEqual({
      page: 'grants',
      cardKey: 'awards',
      filter: { category: 'Youth Mentoring' },
    });
    // Consumed once
    expect(consumePendingWorkspaceArrival('grants')).toBeNull();
    expect(uiActions.length).toBeGreaterThanOrEqual(1);

    const popped = returnFromCrossWorkspaceHop();
    expect(popped?.fromPage).toBe('programs');
    expect(popped?.fromCardKey).toBe('directory');
    expect(peekCrossWorkspaceHopForTarget('grants', 'awards')).toBeNull();
    expect(consumePendingWorkspaceArrival('programs')).toEqual({
      page: 'programs',
      cardKey: 'directory',
    });

    window.removeEventListener('phil-ui-action', onUiAction);
  });

  it('filters out self workspace and hides donor links for high-tier external viewers', () => {
    const programCard = defineCard({
      key: 'directory',
      title: 'Programs',
      page: 'programs',
      group: 'programs',
      size: { min: s(1, 1), max: s(2, 2) },
    });

    const ownerLinks = defaultConnectedWorkspaceLinks(programCard, { tier: 0, role: 'owner' });
    expect(ownerLinks.map((l) => l.targetPage)).toEqual(['grants', 'finances', 'donors']);

    const auditorLinks = defaultConnectedWorkspaceLinks(programCard, { tier: 6, role: 'auditor' });
    expect(auditorLinks.map((l) => l.targetPage)).toEqual(['grants', 'finances']);
  });
});
