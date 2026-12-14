import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { customWorkspacePageVars } from '@lib/workspaceVisualIdentity';
import { createLocalCardLayoutStore } from '../cardLayoutStore';
import { cardRegistry } from '../cardModule';
import type { CardViewer } from '../cardVisibility';
import { WorkspaceCardPage } from '../WorkspaceCardPage';
import rawGala from './blueprints/spring-gala.json';
import { createListCardModule } from './createListCardModule';
import { galaCardGroup, galaCardToModel, type GalaModelOptions } from './models/galaModel';
import { packToPlan } from './packToPlan';
import { parseBlueprint } from './parseBlueprint';
import { renderBrief } from './renderBrief';

const GALA_BLUEPRINT = parseBlueprint(rawGala);

function renderGalaPage(
  options: {
    viewer?: CardViewer;
    modelOptions?: GalaModelOptions;
    onAction?: (actionId: string, rowId?: string) => void;
  } = {},
) {
  const viewer: CardViewer = options.viewer ?? { tier: 0, role: 'executive_director' };
  const onAction = options.onAction ?? vi.fn();
  const plan = packToPlan(GALA_BLUEPRINT);
  const modules = GALA_BLUEPRINT.cards.map((card) =>
    createListCardModule({
      card: { ...card, group: galaCardGroup(card) },
      blueprint: GALA_BLUEPRINT,
      model: galaCardToModel(card, GALA_BLUEPRINT, options.modelOptions),
      onAction,
    }),
  );
  const registry = cardRegistry('programs', modules);
  const store = createLocalCardLayoutStore();
  const briefText = GALA_BLUEPRINT.workspace.intro.replace(
    '$102,000 of $150,000',
    '**$102,000 of $150,000**',
  );

  render(
    <div
      data-testid="custom-workspace-surface"
      data-color-id={GALA_BLUEPRINT.workspace.colorId}
      data-icon-id={GALA_BLUEPRINT.workspace.iconId}
      style={customWorkspacePageVars(GALA_BLUEPRINT.workspace.colorId, false)}
    >
      <WorkspaceCardPage
        registry={registry}
        defaults={plan.seeds}
        store={store}
        orgKey="lumen-arts-alliance"
        viewer={viewer}
        label={`${GALA_BLUEPRINT.workspace.name} cards`}
        openCard={null}
        onOpenCardChange={() => undefined}
        title={GALA_BLUEPRINT.workspace.name}
        subtitle={plan.subtitle}
        brief={renderBrief(briefText)}
      />
    </div>,
  );

  return { onAction };
}

beforeEach(() => {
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

describe('Spring Gala workspace page via createListCardModule + galaModel', () => {
  it('renders all six board cards in order with board numbers and dashed cannot-show card', async () => {
    const onAction = vi.fn();
    renderGalaPage({ onAction });

    expect(screen.getByRole('heading', { level: 1, name: 'Spring Gala' })).toBeInTheDocument();
    expect(
      screen.getByText('Guests, sponsors, auction items, and what the night should raise.'),
    ).toBeInTheDocument();
    expect(screen.getByText('$102,000 of $150,000')).toBeInTheDocument();
    expect(screen.getByTestId('custom-workspace-surface')).toHaveAttribute(
      'data-color-id',
      'events',
    );

    const grid = await screen.findByRole('list', { name: 'Spring Gala cards' });
    const items = within(grid).getAllByRole('listitem');
    expect(items.map((el) => within(el).getByRole('heading').textContent)).toEqual([
      'Raise goal',
      'Seats sold',
      'Sponsor pledges',
      'Ticket check-in',
      'Run of show',
      'Auction items',
    ]);

    // Card 1: Raise goal
    const raiseGoal = items[0]!;
    expect(within(raiseGoal).getByText('$102,000')).toBeInTheDocument();
    expect(within(raiseGoal).getByText('raised of the $150,000 goal, 68%')).toBeInTheDocument();
    expect(within(raiseGoal).getByText('Pledger names: Maya and Tomas')).toBeInTheDocument();
    expect(within(raiseGoal).getByText('Sponsorships')).toBeInTheDocument();
    expect(within(raiseGoal).getByText('$64,000')).toBeInTheDocument();
    expect(within(raiseGoal).getByText('of $90,000')).toBeInTheDocument();
    expect(within(raiseGoal).getByText('Time to the gala used')).toBeInTheDocument();
    expect(within(raiseGoal).getByText('47%')).toBeInTheDocument();
    expect(within(raiseGoal).getByText(', 137 days left')).toBeInTheDocument();

    // Card 2: Seats sold
    const seatsSold = items[1]!;
    expect(within(seatsSold).getByText('Seats')).toBeInTheDocument();
    expect(within(seatsSold).getByText('212 of 300')).toBeInTheDocument();
    expect(within(seatsSold).getByText('Tables with guests')).toBeInTheDocument();
    expect(within(seatsSold).getByText('26 of 30')).toBeInTheDocument();

    // Card 3: Sponsor pledges
    const sponsorPledges = items[2]!;
    expect(within(sponsorPledges).getByText('$86,000')).toBeInTheDocument();
    expect(within(sponsorPledges).getByText('committed')).toBeInTheDocument();
    expect(within(sponsorPledges).getByText('Finance team')).toBeInTheDocument();
    expect(within(sponsorPledges).getByText('11 · $86,000')).toBeInTheDocument();
    expect(within(sponsorPledges).getByText('8 · $64,000')).toBeInTheDocument();
    expect(within(sponsorPledges).getByText('5 · $41,000')).toBeInTheDocument();
    expect(within(sponsorPledges).getByText(/Bayline Credit Union/)).toBeInTheDocument();

    // Card 4: Ticket check-in (dashed cannot-show card without in-card CTA buttons)
    const ticketCheckIn = items[3]!;
    expect(within(ticketCheckIn).getByText("Phil can't show this yet")).toBeInTheDocument();
    expect(
      within(ticketCheckIn).getByText(
        'Want a check-in list for the night, made from your 212 guests?',
      ),
    ).toBeInTheDocument();
    expect(within(ticketCheckIn).queryByRole('button', { name: 'Make the list' })).toBeNull();
    expect(within(ticketCheckIn).queryByRole('button', { name: 'Not now' })).toBeNull();

    // Card 5: Run of show (gantt without today line)
    const runOfShow = items[4]!;
    expect(within(runOfShow).getByText('6:00 to 11:00 PM')).toBeInTheDocument();
    expect(within(runOfShow).getByText('April 18')).toBeInTheDocument();
    expect(within(runOfShow).getByText('Doors and reception')).toBeInTheDocument();
    expect(within(runOfShow).getByText('Paddle raise')).toBeInTheDocument();
    expect(within(runOfShow).getByText('Dancing')).toBeInTheDocument();
    expect(within(runOfShow).getByText('8:30 PM')).toBeInTheDocument();

    // Card 6: Auction items
    const auctionItems = items[5]!;
    expect(within(auctionItems).getByText('34 items')).toBeInTheDocument();
    expect(within(auctionItems).getByText('9 need a value')).toBeInTheDocument();
    expect(within(auctionItems).getByText('Weekend at a Carmel cottage')).toBeInTheDocument();
    expect(within(auctionItems).getByText("Chef's table for 8")).toBeInTheDocument();
    expect(within(auctionItems).getByText('$2,400')).toBeInTheDocument();
    expect(within(auctionItems).getByText('Live auction')).toBeInTheDocument();
    expect(within(auctionItems).getByText('and 30 more')).toBeInTheDocument();
  });

  it('omits sponsor names in restricted mode for managers', async () => {
    renderGalaPage({
      viewer: { tier: 3, role: 'manager' },
      modelOptions: { restricted: true },
    });
    await screen.findByRole('list', { name: 'Spring Gala cards' });
    expect(screen.queryByText(/Bayline Credit Union/)).toBeNull();
    expect(
      screen.getByText('3 sponsors, $23,000 not paid yet. Names are shared with the Finance team.'),
    ).toBeInTheDocument();
  });

  it('hides donor-detail cards (Raise goal and Sponsor pledges) for volunteers', async () => {
    renderGalaPage({ viewer: { tier: 5, role: 'volunteer' } });
    const grid = await screen.findByRole('list', { name: 'Spring Gala cards' });
    const items = within(grid).getAllByRole('listitem');
    expect(items.map((el) => within(el).getByRole('heading').textContent)).toEqual([
      'Seats sold',
      'Ticket check-in',
      'Run of show',
      'Auction items',
    ]);
  });
});
