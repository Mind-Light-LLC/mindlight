import { describe, expect, it } from 'vitest';

import { proposeProgramSurface } from './programSurfaceProposer';
import { parseProgramSurfaceV1 } from './programSurfaceV1';

let counter = 0;
const makeId = () => `id-${(counter += 1)}`;

describe('proposeProgramSurface', () => {
  it('proposes an inventory tool for a food bank description', () => {
    const { surface, rationale } = proposeProgramSurface({
      description: 'We run a food pantry and distribute meals to families.',
      programName: 'Community Pantry',
      makeId,
    });
    const types = surface.modules.map((m) => m.type);
    expect(types).toContain('inventory_catalog');
    expect(surface.headline).toBe('Community Pantry');
    expect(rationale.length).toBe(surface.modules.length);
    expect(parseProgramSurfaceV1(surface).ok).toBe(true);
  });

  it('proposes volunteer and field tools when described', () => {
    const { surface } = proposeProgramSurface({
      description: 'Volunteers plant trees at garden sites across the neighborhood.',
      makeId,
    });
    const types = surface.modules.map((m) => m.type);
    expect(types).toContain('volunteer_shifts');
    expect(types).toContain('field_sites');
  });

  it('proposes a case board and confidential notes for survivor case work, attached', () => {
    const { surface, rationale } = proposeProgramSurface({
      description:
        'Advocates follow each client from intake to closed. Case notes are confidential.',
      programName: 'Survivor services',
      makeId,
    });
    const board = surface.modules.find((m) => m.type === 'staged_records');
    const notes = surface.modules.find((m) => m.type === 'confidential_notes');
    expect(board).toBeDefined();
    expect(notes).toBeDefined();
    expect(notes?.config.for).toBe(board?.id);
    expect(rationale.join(' ')).toMatch(/stages/);
    expect(parseProgramSurfaceV1(surface).ok).toBe(true);
  });

  it('leaves confidential notes unattached when no board is proposed', () => {
    const { surface } = proposeProgramSurface({
      description: 'Board minutes are confidential to the chair.',
      makeId,
    });
    const notes = surface.modules.find((m) => m.type === 'confidential_notes');
    expect(notes?.config.for).toBe('');
    expect(surface.modules.some((m) => m.type === 'staged_records')).toBe(false);
  });

  it('falls back to quick links when nothing matches', () => {
    const { surface, rationale } = proposeProgramSurface({
      description: 'asdf qwerty',
      makeId,
    });
    expect(surface.modules).toHaveLength(1);
    expect(surface.modules[0]?.type).toBe('quick_links');
    expect(rationale[0]).toMatch(/quick links/i);
  });

  it('produces a parseable surface with unique module ids', () => {
    const { surface } = proposeProgramSurface({
      description: 'food pantry with volunteers tracking impact numbers at multiple sites',
      makeId,
    });
    const ids = surface.modules.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(parseProgramSurfaceV1(surface).ok).toBe(true);
  });

  it('uses category to add inventory even when the keyword is absent', () => {
    const { surface, rationale } = proposeProgramSurface({
      description: 'We help neighbors in need every week.',
      category: 'food',
      makeId,
    });
    const types = surface.modules.map((m) => m.type);
    // No keyword matched, but category=food adds inventory + kpi.
    expect(types).toContain('inventory_catalog');
    expect(types).toContain('kpi_strip');
    expect(rationale.length).toBe(surface.modules.length);
    expect(parseProgramSurfaceV1(surface).ok).toBe(true);
  });

  it('does not duplicate a tool already matched by keyword', () => {
    const { surface } = proposeProgramSurface({
      description: 'We run a food pantry and track supplies.',
      category: 'food',
      makeId,
    });
    const inv = surface.modules.filter((m) => m.type === 'inventory_catalog');
    expect(inv.length).toBe(1);
  });

  it('matches keywords found only in the spine context text', () => {
    const { surface } = proposeProgramSurface({
      description: 'A weekly program for the community.',
      contextText: 'We coordinate volunteers to plant trees at restoration sites.',
      makeId,
    });
    const types = surface.modules.map((m) => m.type);
    expect(types).toContain('volunteer_shifts');
    expect(types).toContain('field_sites');
  });

  it('an unmapped category with no keywords still falls back to quick links', () => {
    const { surface } = proposeProgramSurface({
      description: 'A gallery night for local artists.',
      category: 'arts',
      makeId,
    });
    expect(surface.modules.map((m) => m.type)).toEqual(['quick_links']);
  });
});
