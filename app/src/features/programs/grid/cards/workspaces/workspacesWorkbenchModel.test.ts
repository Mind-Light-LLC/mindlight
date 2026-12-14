import { afterEach, describe, expect, it, vi } from 'vitest';
import { programsPageFixture } from '../../data/programsPageFixture';

const portal = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock('@features/phil', () => ({
  openSidePortal: (...args: unknown[]) => portal.open(...args),
}));

import {
  STORY_THEMES,
  launchLeadHandoffDraft,
  mergeAssignedStaffIds,
  streamImpactStoryDraft,
} from './workspacesWorkbenchModel';

afterEach(() => vi.clearAllMocks());

describe('workspacesWorkbenchModel', () => {
  it('merges assigned staff deduplicated and launches handoff and impact story drafts', () => {
    expect(mergeAssignedStaffIds(['team-ana'], 'team-ben')).toEqual(['team-ben', 'team-ana']);
    expect(mergeAssignedStaffIds(['team-ben'], 'team-ben')).toEqual(['team-ben']);

    const data = programsPageFixture();
    launchLeadHandoffDraft(data, data.programs[0], 'Ana Ruiz', 'Program Director', data.roster[0]);
    streamImpactStoryDraft(data, data.programs[0], STORY_THEMES[0], []);
    expect(portal.open).toHaveBeenCalledTimes(2);
  });
});
