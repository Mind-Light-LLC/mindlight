import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { WorkspaceDataProvider, useWorkspaceData, deriveIsOwner } from './WorkspaceDataContext';

const BASE = {
  nonprofit: { id: 'np-1', name: 'Riverside Arts' },
  user: { id: 'u-1' },
  team: [{ profile_id: 'u-1', role: 'member' }],
  events: [],
  donations: [],
  volunteers: [],
  invitations: [],
  rsvps: [],
  tickets: [],
  refresh: vi.fn(),
};

function Probe() {
  const { nonprofit, isOwner, volunteers } = useWorkspaceData();
  return (
    <div>
      <span data-testid="org">{(nonprofit as { name?: string })?.name}</span>
      <span data-testid="owner">{String(isOwner)}</span>
      <span data-testid="volunteers">{volunteers.length}</span>
    </div>
  );
}

describe('deriveIsOwner', () => {
  it.each(['founder', 'executive_director', 'admin'])('treats %s as leadership', (role) => {
    expect(deriveIsOwner([{ profile_id: 'u-1', role }], 'u-1')).toBe(true);
  });

  it('does not promote an ordinary member', () => {
    expect(deriveIsOwner([{ profile_id: 'u-1', role: 'member' }], 'u-1')).toBe(false);
  });

  it('does not read another person row as the viewer', () => {
    expect(deriveIsOwner([{ profile_id: 'someone-else', role: 'founder' }], 'u-1')).toBe(false);
  });

  it('is false without a user, a team, or a role', () => {
    expect(deriveIsOwner([{ profile_id: 'u-1', role: 'founder' }], null)).toBe(false);
    expect(deriveIsOwner([], 'u-1')).toBe(false);
    expect(deriveIsOwner([{ profile_id: 'u-1' }], 'u-1')).toBe(false);
  });
});

describe('WorkspaceDataProvider', () => {
  it('serves the payload to a body that asks for it', () => {
    render(
      <WorkspaceDataProvider {...BASE} volunteers={[{ id: 'v1' }, { id: 'v2' }]}>
        <Probe />
      </WorkspaceDataProvider>,
    );
    expect(screen.getByTestId('org').textContent).toBe('Riverside Arts');
    expect(screen.getByTestId('volunteers').textContent).toBe('2');
  });

  it('derives leadership once, for every body', () => {
    render(
      <WorkspaceDataProvider {...BASE} team={[{ profile_id: 'u-1', role: 'founder' }]}>
        <Probe />
      </WorkspaceDataProvider>,
    );
    expect(screen.getByTestId('owner').textContent).toBe('true');
  });

  /**
   * Throwing beats returning empties. A body that mounted outside the provider
   * and quietly rendered "no donors" would be indistinguishable from an org
   * that genuinely has none, which is the exact honest-empty failure this
   * codebase has shipped before.
   */
  it('throws outside a provider instead of reporting empty data', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    // jsdom reports the render throw as an uncaught window error and prints its
    // stack past the console spy; cancel that one event for this render only.
    const cancel = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener('error', cancel);
    try {
      expect(() => render(<Probe />)).toThrow(/WorkspaceDataProvider/);
    } finally {
      window.removeEventListener('error', cancel);
      quiet.mockRestore();
    }
  });
});
