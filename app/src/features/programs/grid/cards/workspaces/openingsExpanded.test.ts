import { describe, expect, it } from 'vitest';
import { programsPageFixture } from '../../data/programsPageFixture';
import { resolveOpeningsSelection } from './openingsExpanded';

describe('openingsExpanded', () => {
  it('resolves a program and lead selection from page data', () => {
    const sel = resolveOpeningsSelection(programsPageFixture(), 'all', null, null, {});
    expect(sel.selectedProgram).not.toBeNull();
  });
});
