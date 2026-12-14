import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Award } from 'lucide-react';
import { cardRegistry, cardSize, defineCard } from '@features/widgets';
import type { CardModule } from '@features/widgets';
import { programsPageFixture } from '../data/programsPageFixture';
import { buildProgramConnectedLinks, useProgramsOpenCard } from './programConnectedLinks';

function makeProgramsRegistry() {
  const enrolledModule: CardModule = {
    card: defineCard({
      key: 'enrolled',
      title: 'Enrolled',
      page: 'programs',
      group: 'programs',
      size: { min: cardSize(1, 1), max: cardSize(2, 1), defaultSize: cardSize(1, 1) },
    }),
    icon: Award,
    popup: { size: 'lg' },
    useCardState: () => ({ status: 'ready' }),
    stencil: { kind: 'figure', useModel: () => ({ value: { display: '0' }, line: 'Enrolled' }) },
    expanded: {
      kind: 'dossier-split',
      useModel: () => ({
        listTitle: 'Enrolled',
        items: [],
        selectedId: null,
        detail: null,
        zeroLine: '',
      }),
    },
  };
  return cardRegistry('programs', [enrolledModule]);
}

describe('buildProgramConnectedLinks', () => {
  it('includes Grants, Finances, and Donors for tier 0..4 viewers and formats plural count', () => {
    const data = programsPageFixture();
    const links = buildProgramConnectedLinks(data, { tier: 2, role: 'program_director' });
    expect(links.map((l) => l.id)).toEqual([
      'programs-to-grants',
      'programs-to-finances',
      'programs-to-donors',
    ]);
    expect(links[0]?.detail).toBe('4 programs · Awards & obligations');
  });

  it('formats singular and zero-program portfolio labels and hides Donors for tier 5+ viewers', () => {
    const base = programsPageFixture();
    const single = programsPageFixture({ programs: base.programs.slice(0, 1) });
    const singleLinks = buildProgramConnectedLinks(single, { tier: 5, role: 'volunteer' });
    expect(singleLinks.map((l) => l.id)).toEqual(['programs-to-grants', 'programs-to-finances']);
    expect(singleLinks[0]?.detail).toBe('1 program · Awards & obligations');

    const empty = programsPageFixture({ programs: [] });
    const emptyLinks = buildProgramConnectedLinks(empty, { tier: 99 });
    expect(emptyLinks[0]?.detail).toBe('Program portfolio · Awards & obligations');
  });
});

describe('useProgramsOpenCard', () => {
  it('promotes legacy tab deep links into the card query parameter and updates openCard', () => {
    const registry = makeProgramsRegistry();
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/dashboard?tab=programs:enrolled'] },
        children,
      );

    const { result } = renderHook(
      () => ({
        hook: useProgramsOpenCard(registry, null),
        location: useLocation(),
      }),
      { wrapper },
    );

    expect(result.current.hook.openCard).toBe('enrolled');
    expect(result.current.location.search).toContain('tab=programs');

    act(() => {
      result.current.hook.setOpenCard(null);
    });
    expect(result.current.hook.openCard).toBeNull();
  });
});
