import { describe, expect, it } from 'vitest';
import { L, card, resolveCardAuthority, resolveCardStencil } from './stakeholderCardParts';
import { buildSharedStakeholderCards } from './stakeholderCardSharedDefs';

describe('buildSharedStakeholderCards', () => {
  it('enforces approval authority, RLS lineage, and descriptor-only sharing invariants on shared cards', () => {
    const shared = buildSharedStakeholderCards(L, card);

    expect(shared.needsYou.key).toBe('needs-you');
    expect(resolveCardAuthority(shared.needsYou)).toBe('approve');
    expect(shared.needsYou.lineage).toBe(L.approvals);
    expect(resolveCardStencil(shared.needsYou)).toEqual({ kind: 'actions' });

    expect(shared.customWorkspaces.key).toBe('custom-workspaces');
    expect(resolveCardAuthority(shared.customWorkspaces)).toBe('approve');
    expect(shared.customWorkspaces.documentClause).toContain('D-2026-10-06d');
    expect(shared.customWorkspaces.defaultRelayTarget).toBe('public_site_grid');
    expect(shared.customWorkspaces.lineage).toBe(L.custom);
    expect(resolveCardStencil(shared.customWorkspaces)).toEqual({ kind: 'setup' });

    expect(shared.people.key).toBe('people');
    expect(resolveCardAuthority(shared.people)).toBe('approve');
    expect(shared.people.lineage).toBe(L.members);
    expect(resolveCardStencil(shared.people)).toEqual({ kind: 'roster' });

    expect(shared.connections.key).toBe('connections');
    expect(resolveCardAuthority(shared.connections)).toBe('auto');
    expect(shared.connections.lineage).toBe(L.grants2way);
    expect(shared.connections.emptyState.sentence).toContain('until both sides accept');
    expect(resolveCardStencil(shared.connections)).toEqual({ kind: 'roster' });
  });
});
