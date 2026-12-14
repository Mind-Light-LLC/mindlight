import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { WorkspaceCardPage } from '../WorkspaceCardPage';
import type { CardLayoutStore } from '../cardLayoutStore';
import { cardRegistry } from '../cardModule';
import type { CardViewer } from '../cardVisibility';
import rawTutoringJson from './blueprints/tutoring-matches.json';
import { createListCardModule } from './createListCardModule';
import {
  dispatchSuggestMatch,
  mapTutoringCard,
  SUGGEST_MATCH_ACTION_ID,
} from './models/tutoringModel';
import { packToPlan } from './packToPlan';
import { parseBlueprint } from './parseBlueprint';
import { renderBrief } from './renderBrief';

const FIXED_NOW = new Date('2026-12-11T12:00:00Z');
const STAFF_VIEWER: CardViewer = { tier: 4, role: 'staff' };
const VOLUNTEER_VIEWER: CardViewer = { tier: 5, role: 'volunteer' };

function createMemoryStore(): CardLayoutStore {
  const saved = new Map<
    string,
    readonly { cardKey: string; position: number; colSpan: number; rowSpan: number }[]
  >();
  const keyOf = (scope: { orgKey: string | null | undefined; page: string }) =>
    `${scope.orgKey ?? 'anon'}:${scope.page}`;
  return {
    load: async (scope) => saved.get(keyOf(scope)) ?? null,
    save: async (scope, rows) => {
      saved.set(keyOf(scope), rows);
    },
    reset: async (scope) => {
      saved.delete(keyOf(scope));
    },
  };
}

function renderTutoringPage(options: {
  viewer: CardViewer;
  onAction?: (actionId: string, rowId?: string) => void;
  injectFullNames?: boolean;
}) {
  const base = parseBlueprint(rawTutoringJson);
  const blueprint = options.injectFullNames
    ? {
        ...base,
        cards: base.cards.map((card) =>
          card.key === 'waiting'
            ? {
                ...card,
                rows: (card.rows ?? []).map((row, idx) => ({
                  ...row,
                  id: `student-${idx + 1}`,
                  full_name: `Private Minor Name ${idx + 1}`,
                })),
              }
            : card,
        ),
      }
    : base;

  const plan = packToPlan(blueprint);
  const modules = blueprint.cards.map((card) =>
    createListCardModule({
      card,
      blueprint,
      model: mapTutoringCard(card, blueprint, { now: FIXED_NOW, viewer: options.viewer }),
      onAction: (actionId, rowId) => {
        options.onAction?.(actionId, rowId);
        if (actionId.startsWith(`${SUGGEST_MATCH_ACTION_ID}:`)) {
          const [, id = '', initials = ''] = actionId.split(':');
          dispatchSuggestMatch(rowId ?? id, initials);
        }
      },
    }),
  );
  const registry = cardRegistry('programs', modules);

  return render(
    <WorkspaceCardPage
      title={blueprint.workspace.name}
      subtitle={blueprint.workspace.subtitle}
      brief={renderBrief(blueprint.workspace.intro)}
      registry={registry}
      defaults={plan.seeds}
      store={createMemoryStore()}
      orgKey="org-bright-path"
      viewer={options.viewer}
      label={`${blueprint.workspace.name} cards`}
      openCard={null}
      onOpenCardChange={() => undefined}
    />,
  );
}

beforeEach(() => {
  resetOverlayRuntime();
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1200);
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('PointerEvent', MouseEvent);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Tutoring Matches board page', () => {
  it('renders all 5 cards with board numbers, rings without pace, 20-slot bars, and footnote dashed card', async () => {
    const onAction = vi.fn();
    renderTutoringPage({ viewer: STAFF_VIEWER, onAction });

    expect(screen.getByRole('heading', { level: 1, name: 'Tutoring Matches' })).toBeInTheDocument();
    expect(screen.queryByText('Updated this morning')).toBeNull();

    const grid = await screen.findByRole('list', { name: 'Tutoring Matches cards' });
    const items = within(grid).getAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(items.map((el) => within(el).getByRole('heading').textContent)).toEqual([
      'Students waiting for a tutor',
      'Reading level growth',
      'Tutor hours this month',
      'Sessions this term',
      'Parent consent forms',
    ]);

    // Card 1: Students waiting
    expect(screen.getByText('17 waiting')).toBeInTheDocument();
    expect(screen.getByText('oldest first')).toBeInTheDocument();
    expect(screen.getByText('Full names: program staff only')).toBeInTheDocument();
    for (const initials of ['J.M.', 'A.R.', 'T.N.', 'D.S.', 'M.P.', 'K.L.']) {
      expect(screen.getByText(initials)).toBeInTheDocument();
    }
    expect(screen.getByText('19 days')).toBeInTheDocument();
    expect(screen.getByText('and 11 more. 5 have waited more than two weeks.')).toBeInTheDocument();

    // Card 2: Reading level growth (3 rings, no pace line)
    expect(screen.getByText('61%')).toBeInTheDocument();
    expect(screen.getByText('87')).toBeInTheDocument();
    expect(screen.getByText('31')).toBeInTheDocument();
    expect(screen.getByText('136')).toBeInTheDocument();
    const donut = screen.getByTestId('v8-donut');
    expect(donut.querySelectorAll('line')).toHaveLength(0);

    // Card 3: Tutor hours this month
    const hoursCard = items[2]!;
    expect(within(hoursCard).getByText('507 hrs')).toBeInTheDocument();
    expect(within(hoursCard).getByText('Dec 1')).toBeInTheDocument();
    expect(within(hoursCard).getByText('Dec 7')).toBeInTheDocument();
    expect(within(hoursCard).getByText('Dec 11')).toBeInTheDocument();

    // Card 4: Sessions this term (3x2 stacked bars with 20 slots)
    expect(screen.getByText('2,184 sessions')).toBeInTheDocument();
    expect(screen.getByText('Most misses in Thanksgiving week')).toBeInTheDocument();
    expect(screen.getByText('1,987')).toBeInTheDocument();
    expect(screen.getByText('197')).toBeInTheDocument();
    expect(screen.getByText('Week of Dec 14, still ahead')).toBeInTheDocument();

    // Card 5: Parent consent forms (dashed card with footnote, no in-card CTA buttons)
    expect(screen.getByText("Phil can't show this yet")).toBeInTheDocument();
    expect(
      screen.getByText('Nothing on record yet. Want a list to track consent?'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Phil looked in Students, Sessions, and Memory and files. Nothing on record.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create a consent list' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Import a spreadsheet' })).toBeNull();
  });

  it('keeps minor full names out of the DOM for volunteers and hides Suggest a match buttons', async () => {
    renderTutoringPage({ viewer: VOLUNTEER_VIEWER, injectFullNames: true });
    await screen.findByRole('list', { name: 'Tutoring Matches cards' });

    expect(document.body.textContent).not.toContain('Private Minor Name');
    expect(screen.getByText('J.M.')).toBeInTheDocument();
    expect(screen.getByText('Full names: program staff only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Suggest a match/ })).toBeNull();
  });

  it('stages a Suggest a match Phil prompt for staff with row id and initials only, never full names', async () => {
    const philEvents: CustomEvent[] = [];
    const listener = (event: Event) => {
      philEvents.push(event as CustomEvent);
    };
    window.addEventListener('open-phil', listener);

    try {
      renderTutoringPage({ viewer: STAFF_VIEWER, injectFullNames: true });
      await screen.findByRole('list', { name: 'Tutoring Matches cards' });

      expect(document.body.textContent).not.toContain('Private Minor Name');
      const suggestBtn = screen.getByRole('button', { name: 'Suggest a match for J.M.' });
      fireEvent.click(suggestBtn);

      expect(philEvents).toHaveLength(1);
      const detail = philEvents[0]?.detail as {
        prompt: string;
        modeKey: string;
        submitImmediately: boolean;
      };
      expect(detail.modeKey).toBe('programs');
      expect(detail.submitImmediately).toBe(false);
      expect(detail.prompt).toContain('student-1');
      expect(detail.prompt).toContain('J.M.');
      expect(detail.prompt).not.toContain('Private Minor Name');
    } finally {
      window.removeEventListener('open-phil', listener);
    }
  });
});
