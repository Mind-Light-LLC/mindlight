import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CardFrame } from '../CardFrame';
import { cardSize } from '../cardSizes';
import { CardFace } from '../stencils/StencilFace';
import pantryRaw from './blueprints/pantry-food-distribution.json';
import { createListCardModule } from './createListCardModule';
import { mapPantryCardModel } from './models/pantryModel';
import { parseBlueprint } from './parseBlueprint';

const PANTRY_BLUEPRINT = parseBlueprint(pantryRaw);

function renderPantryBoard(onAction = vi.fn()) {
  const modules = PANTRY_BLUEPRINT.cards.map((card) =>
    createListCardModule({
      card,
      blueprint: PANTRY_BLUEPRINT,
      model: mapPantryCardModel(card, PANTRY_BLUEPRINT),
      onAction,
    }),
  );

  const view = render(
    <div>
      {modules.map((mod) => {
        const state = mod.useCardState();
        const size = cardSize(mod.card.defaultSize.colSpan, mod.card.defaultSize.rowSpan);
        const sizeClass = size.colSpan === 2 && size.rowSpan === 2 ? 'large' : 'wide';
        const slot = {
          card: mod.card,
          visibility: 'full' as const,
          savedSize: size,
          size,
          sizeClass: sizeClass as 'large' | 'wide',
          lifted: false,
          controls: {
            arranging: false,
            busy: null,
            handle: null,
            onNextSize: null,
            onCornerDown: null,
          },
        };
        return (
          <section key={mod.card.key} data-testid={`pantry-card-${mod.card.key}`}>
            <CardFrame slot={slot} icon={mod.icon} state={state} onOpen={() => {}}>
              <CardFace module={mod} slot={slot} />
            </CardFrame>
          </section>
        );
      })}
    </div>,
  );

  return { view, modules, onAction };
}

describe('pantry-food-distribution board page rendering', () => {
  it('renders all 5 cards with board numbers, paired bars, runway table, gantt without today line, 64.5% pace meter, and two-button cannot-show card', () => {
    const onAction = vi.fn();
    renderPantryBoard(onAction);

    // Card 1: Households this week (paired bars)
    const households = screen.getByTestId('pantry-card-households-this-week');
    expect(within(households).getByText('533 households')).toBeInTheDocument();
    expect(
      within(households).getByText('Week of Dec 14. Up 9% on the week before, when 489 came.'),
    ).toBeInTheDocument();
    expect(within(households).getByText('Names: intake leads only')).toBeInTheDocument();
    expect(within(households).getByText('112')).toBeInTheDocument();
    expect(within(households).getByText('134')).toBeInTheDocument();
    expect(within(households).getByText('287')).toBeInTheDocument();
    expect(within(households).getByText('This week')).toBeInTheDocument();
    expect(within(households).getByText('533')).toBeInTheDocument();
    expect(within(households).getByText('Week before')).toBeInTheDocument();
    expect(within(households).getByText('489')).toBeInTheDocument();
    expect(within(households).getByText('Saturday share')).toBeInTheDocument();
    expect(within(households).getByText('54%')).toBeInTheDocument();
    expect(
      within(households).getByText(
        'From your Visits list, 1,947 rows, imported from Weekly sign-in sheet.xlsx',
      ),
    ).toBeInTheDocument();

    // Card 2: Running low (runway table)
    const runningLow = screen.getByTestId('pantry-card-running-low');
    expect(within(runningLow).getByText('4 items under a week')).toBeInTheDocument();
    expect(within(runningLow).getByText('Rice: 2 days')).toBeInTheDocument();
    expect(within(runningLow).getByText('Rice, 20 lb bags')).toBeInTheDocument();
    expect(within(runningLow).getByText('Canned beans')).toBeInTheDocument();
    expect(within(runningLow).getByText('Infant formula')).toBeInTheDocument();
    expect(within(runningLow).getByText('Diapers, size 4')).toBeInTheDocument();
    expect(
      within(runningLow).getByText(
        'and 3 more under two weeks: cooking oil, peanut butter, oatmeal.',
      ),
    ).toBeInTheDocument();
    const reorderRice = within(runningLow).getByRole('button', { name: 'Reorder rice' });
    fireEvent.click(reorderRice);
    expect(onAction).toHaveBeenCalledWith('reorder:rice-20-lb-bags', 'rice-20-lb-bags');

    // Card 3: Saturday volunteer shifts (gantt without today line)
    const shifts = screen.getByTestId('pantry-card-saturday-volunteer-shifts');
    expect(within(shifts).getByText('17 of 22 spots filled')).toBeInTheDocument();
    expect(within(shifts).getByText('5 open')).toBeInTheDocument();
    expect(within(shifts).getByText('Setup')).toBeInTheDocument();
    expect(within(shifts).getByText('4 of 4')).toBeInTheDocument();
    expect(within(shifts).getByText('Intake')).toBeInTheDocument();
    expect(within(shifts).getByText('3 of 5')).toBeInTheDocument();
    expect(within(shifts).getByText('Distribution')).toBeInTheDocument();
    expect(within(shifts).getByText('9 of 10')).toBeInTheDocument();
    expect(within(shifts).getByText('Cleanup')).toBeInTheDocument();
    expect(within(shifts).getByText('1 of 3')).toBeInTheDocument();
    expect(within(shifts).getByText('7 AM')).toBeInTheDocument();
    expect(within(shifts).getByText('10 AM')).toBeInTheDocument();
    expect(within(shifts).getByText('1 PM')).toBeInTheDocument();
    expect(shifts.querySelector('[class*="ganttToday"]')).toBeNull();

    // Card 4: Pounds vs food bank target (meter with 64.5% pace tick)
    const pounds = screen.getByTestId('pantry-card-pounds-vs-food-bank-target');
    expect(within(pounds).getByText('18,400 lb')).toBeInTheDocument();
    expect(
      within(pounds).getByText('of 25,000 lb in December, 74%. 6,600 lb to go.'),
    ).toBeInTheDocument();
    expect(within(pounds).getByText('Ahead of pace')).toBeInTheDocument();
    expect(within(pounds).getByText('Dec 1')).toBeInTheDocument();
    expect(within(pounds).getByText('Pace for Dec 20: 16,130 lb')).toBeInTheDocument();
    expect(within(pounds).getByText('Dec 31')).toBeInTheDocument();
    const paceTick = pounds.querySelector('[class*="pace"]');
    expect(paceTick).not.toBeNull();
    expect(paceTick).toHaveStyle({ left: '64.5%' });

    // Card 5: Mobile pantry stops (dashed cannot-show card without in-card CTA buttons)
    const mobile = screen.getByTestId('pantry-card-mobile-pantry-stops');
    expect(within(mobile).getByText("Phil can't show this yet")).toBeInTheDocument();
    expect(
      within(mobile).getByText(
        'Nothing on record lists your mobile stops yet. Want a list for stops and routes?',
      ),
    ).toBeInTheDocument();
    expect(within(mobile).queryByRole('button', { name: 'Create a list' })).toBeNull();
    expect(within(mobile).queryByRole('button', { name: 'Import a spreadsheet' })).toBeNull();
  });
});
