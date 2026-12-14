import { describe, expect, it } from 'vitest';
import {
  hasMultipleWorkspaces,
  listWorkspaceNonprofits,
  workspaceRoleLine,
} from './workspaceMemberships';

const twoOrgProfile = {
  user_type: 'nonprofit_admin',
  nonprofit_id: 'np-stars',
  workspaceAccess: {
    accessState: 'active_admin',
    nonprofitId: 'np-stars',
    memberships: [
      { nonprofitId: 'np-stars', nonprofitName: 'Stars', role: 'admin' },
      { nonprofitId: 'np-peoples', nonprofitName: 'All Peoples', role: 'admin' },
    ],
  },
};

describe('listWorkspaceNonprofits', () => {
  it('lists every workspace in snapshot order', () => {
    expect(listWorkspaceNonprofits(twoOrgProfile)).toEqual([
      { nonprofitId: 'np-stars', name: 'Stars', role: 'admin' },
      { nonprofitId: 'np-peoples', name: 'All Peoples', role: 'admin' },
    ]);
  });

  it('falls back to the single snapshot org when memberships are absent', () => {
    expect(
      listWorkspaceNonprofits({
        user_type: 'nonprofit_admin',
        workspaceAccess: { accessState: 'active_admin', nonprofitId: 'np-7' },
      }),
    ).toEqual([{ nonprofitId: 'np-7', name: null, role: null }]);
  });

  it('falls back to the legacy profile link when there is no snapshot', () => {
    expect(listWorkspaceNonprofits({ user_type: 'nonprofit_admin', nonprofit_id: 'np-2' })).toEqual(
      [{ nonprofitId: 'np-2', name: null, role: null }],
    );
  });

  it('returns nothing for an identity with no workspace', () => {
    expect(listWorkspaceNonprofits({ user_type: 'donor' })).toEqual([]);
    expect(listWorkspaceNonprofits(null)).toEqual([]);
  });

  it('drops duplicate and malformed entries', () => {
    expect(
      listWorkspaceNonprofits({
        workspaceAccess: {
          memberships: [
            { nonprofitId: 'np-1', nonprofitName: 'One' },
            { nonprofitId: 'np-1', nonprofitName: 'One again' },
            { nonprofitId: '   ' },
            { nonprofitName: 'No id' },
          ],
        },
      } as never),
    ).toEqual([{ nonprofitId: 'np-1', name: 'One', role: null }]);
  });

  it('carries each membership job title, trimmed, and leaves a blank one out', () => {
    const entries = listWorkspaceNonprofits({
      workspaceAccess: {
        memberships: [
          {
            nonprofitId: 'np-1',
            nonprofitName: 'One',
            role: 'admin',
            title: ' Executive Director ',
          },
          { nonprofitId: 'np-2', nonprofitName: 'Two', role: 'staff', title: '   ' },
          { nonprofitId: 'np-3', nonprofitName: 'Three', role: 'staff', title: 42 },
        ],
      },
    } as never);
    expect(entries).toEqual([
      { nonprofitId: 'np-1', name: 'One', role: 'admin', title: 'Executive Director' },
      { nonprofitId: 'np-2', name: 'Two', role: 'staff' },
      { nonprofitId: 'np-3', name: 'Three', role: 'staff' },
    ]);
    expect('title' in entries[1]).toBe(false);
    expect('title' in entries[2]).toBe(false);
  });
});

describe('workspaceRoleLine', () => {
  const entry = (role: string | null, title?: string) => ({
    nonprofitId: 'np-1',
    name: 'One',
    role,
    ...(title === undefined ? {} : { title }),
  });

  it('reads the job title, then the seat', () => {
    expect(workspaceRoleLine(entry('admin', 'Executive Director'))).toBe(
      'Executive Director · Admin',
    );
  });

  it('writes the seat in sentence case', () => {
    expect(workspaceRoleLine(entry('board_member', 'Treasurer'))).toBe('Treasurer · Board member');
    expect(workspaceRoleLine(entry('owner'))).toBe('Owner');
  });

  it('shows the title alone when there is no seat', () => {
    expect(workspaceRoleLine(entry(null, 'Grant Writer'))).toBe('Grant Writer');
    expect(workspaceRoleLine(entry('  ', 'Grant Writer'))).toBe('Grant Writer');
  });

  it('drops a seat that only repeats the title', () => {
    expect(workspaceRoleLine(entry('executive_director', 'Executive Director'))).toBe(
      'Executive Director',
    );
    expect(workspaceRoleLine(entry('co_founder', 'Co-Founder'))).toBe('Co-Founder');
  });

  it('is null when the workspace knows neither, or there is no workspace', () => {
    expect(workspaceRoleLine(entry(null))).toBeNull();
    expect(workspaceRoleLine(entry(null, '   '))).toBeNull();
    expect(workspaceRoleLine(undefined)).toBeNull();
    expect(workspaceRoleLine(null)).toBeNull();
  });
});

describe('hasMultipleWorkspaces', () => {
  it('is true only past one workspace', () => {
    expect(hasMultipleWorkspaces(twoOrgProfile)).toBe(true);
    expect(hasMultipleWorkspaces({ user_type: 'nonprofit_admin', nonprofit_id: 'np-2' })).toBe(
      false,
    );
    expect(hasMultipleWorkspaces(null)).toBe(false);
  });
});
