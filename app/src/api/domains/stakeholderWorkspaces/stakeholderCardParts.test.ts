import { describe, expect, it } from 'vitest';
import {
  L,
  ROOMS_SETTINGS,
  card,
  connections,
  customWorkspaces,
  needsYou,
  parseStencilSpec,
  people,
  resolveCardStencil,
  room,
} from './stakeholderCardParts';

describe('stakeholderCardParts', () => {
  it('builds card and room descriptors with explicit lineage and empty-door targets', () => {
    const sampleCard = card('sample', 'Sample Card', '2x1', 'From test record', L.grants, [
      'Nothing yet',
      'Add a grant to start.',
      'Open grants',
      'tab:grants',
    ]);
    expect(sampleCard.emptyState.actionTarget).toBe('tab:grants');
    const sampleRoom = room('grants', 'Grants', 'FileText', 'primary', 10, [sampleCard]);
    expect(sampleRoom.cards).toHaveLength(1);
    expect(needsYou.key).toBe('needs-you');
    expect(customWorkspaces.defaultSpan).toBe('4x1');
    expect(people.emptyState.actionTarget).toBe('settings:team-permissions');
    expect(connections.lineage.apiBarrel).toBe('@api/stakeholderPrincipals');
    expect(ROOMS_SETTINGS.railGroup).toBe('more');
  });

  it('parses stencil specs and falls back to figure when stencil is absent', () => {
    expect(parseStencilSpec('actions')).toEqual({ kind: 'actions' });
    expect(parseStencilSpec('chart:sankey')).toEqual({ kind: 'chart', variant: 'sankey' });
    expect(parseStencilSpec('chart:unknown')).toEqual({ kind: 'chart', variant: 'bars' });
    expect(parseStencilSpec('unknown-stencil')).toEqual({ kind: 'figure' });

    expect(resolveCardStencil(needsYou)).toEqual({ kind: 'actions' });
    expect(resolveCardStencil(customWorkspaces)).toEqual({ kind: 'setup' });
    expect(resolveCardStencil(people)).toEqual({ kind: 'roster' });
    expect(resolveCardStencil(connections)).toEqual({ kind: 'roster' });
    expect(resolveCardStencil({})).toEqual({ kind: 'figure' });
  });
});
