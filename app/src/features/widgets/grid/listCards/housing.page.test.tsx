import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CardFrame, type CardSlot } from '../CardFrame';
import type { CardModule } from '../cardModule';
import { sizeClass } from '../cardSizes';
import { cardViewerForRole, cardVisibility } from '../cardVisibility';
import { CardFace } from '../stencils/StencilFace';
import rawHousingBlueprint from './blueprints/housing-placements.json';
import { createListCardModule } from './createListCardModule';
import { mapHousingCardModel } from './models/housingModel';
import { parseBlueprint } from './parseBlueprint';

const BLUEPRINT = parseBlueprint(rawHousingBlueprint);
const DIRECTOR = cardViewerForRole('director');
const VOLUNTEER = cardViewerForRole('volunteer');
const AUDITOR = cardViewerForRole('auditor');

function slotFor(mod: CardModule): CardSlot {
  const size = mod.card.defaultSize;
  return {
    card: mod.card,
    visibility: 'full',
    savedSize: size,
    size,
    sizeClass: sizeClass(size),
    lifted: false,
    controls: {
      arranging: false,
      busy: null,
      handle: null,
      onNextSize: null,
      onCornerDown: null,
      onRemove: null,
    },
  };
}

function CardHarness({ mod }: { mod: CardModule }) {
  const state = mod.useCardState();
  const slot = slotFor(mod);
  return (
    <CardFrame icon={mod.icon} state={state} slot={slot} onOpen={() => undefined}>
      <CardFace module={mod} slot={slot} />
    </CardFrame>
  );
}

describe('Housing Placements board page cards', () => {
  it('renders all 5 cards with board numbers and wires dashed card and row actions', () => {
    const onAction = vi.fn();
    const modules = BLUEPRINT.cards.map((card) =>
      createListCardModule({
        card,
        blueprint: BLUEPRINT,
        model: mapHousingCardModel(card, BLUEPRINT, { mode: 'sample', viewer: DIRECTOR }),
        onAction,
      }),
    );

    render(
      <div>
        {modules.map((mod) => (
          <CardHarness key={mod.card.key} mod={mod} />
        ))}
      </div>,
    );

    // 1. Households searching (funnel)
    expect(screen.getByText('23 searching now')).toBeInTheDocument();
    expect(screen.getByText('13 stuck on documents')).toBeInTheDocument();
    expect(screen.getByText('62 · 100%')).toBeInTheDocument();
    expect(screen.getByText('From Case Management, 62 households')).toBeInTheDocument();

    // 2. Placements vs county contract (battery)
    expect(screen.getByText('of 60 households housed')).toBeInTheDocument();
    expect(screen.getByText('On pace')).toBeInTheDocument();
    expect(
      screen.getByText(
        'On pace: 63% housed with 58% of the contract year gone. 22 households to go.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '38 of 60 households housed' })).toBeInTheDocument();

    // 3. Unit inspections (dashed cannot-show state without in-card CTA buttons)
    expect(screen.getByText("Phil can't show this yet")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create a list' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Not now' })).toBeNull();

    // 4. Landlords to call (table with lock pill + Call actions)
    expect(screen.getByText('4 quiet for a month')).toBeInTheDocument();
    expect(screen.getByText('Oldest first. 11 open units between them.')).toBeInTheDocument();
    expect(screen.getByText('Phone numbers: housing leads only')).toBeInTheDocument();
    expect(screen.getByText('Alder Court Apartments')).toBeInTheDocument();
    expect(
      screen.getByText('Next up: 6 more landlords quiet for 3 to 4 weeks.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Call Alder Court Apartments' }));
    expect(onAction).toHaveBeenCalledWith('call:landlord-0', 'landlord-0');

    // 5. Grants paying for placements (stacked bars)
    expect(screen.getByText('$521,000')).toBeInTheDocument();
    expect(screen.getByText('spent of $850,000')).toBeInTheDocument();
    expect(
      screen.getByText('61% of placement money used. Oakland HHAP closes June 30, 2027.'),
    ).toBeInTheDocument();
    expect(screen.getByText('$268K of $420K')).toBeInTheDocument();
    expect(screen.getByText('$521K')).toBeInTheDocument();
    expect(screen.getByText('$329K')).toBeInTheDocument();
    expect(screen.getByText('From Grants, 3 awards')).toBeInTheDocument();
  });

  it('shows the honest dashed "Phil can\'t show this yet" state in production when rows are absent', () => {
    const modules = BLUEPRINT.cards.map((card) =>
      createListCardModule({
        card,
        blueprint: BLUEPRINT,
        model: mapHousingCardModel(card, BLUEPRINT),
      }),
    );

    render(
      <div>
        {modules.map((mod) => (
          <CardHarness key={mod.card.key} mod={mod} />
        ))}
      </div>,
    );

    expect(screen.getAllByText("Phil can't show this yet")).toHaveLength(5);
  });

  it('enforces summary visibility on grants and hides landlord Call buttons for non-leads', () => {
    const landlordsCard = BLUEPRINT.cards.find((c) => c.key === 'landlords-to-call')!;
    const grantsCard = BLUEPRINT.cards.find((c) => c.key === 'grants-paying-for-placements')!;

    const grantsMod = createListCardModule({
      card: grantsCard,
      blueprint: BLUEPRINT,
      model: mapHousingCardModel(grantsCard, BLUEPRINT, { mode: 'sample' }),
    });
    expect(cardVisibility(grantsMod.card, DIRECTOR)).toBe('full');
    expect(cardVisibility(grantsMod.card, VOLUNTEER)).toBe('hidden');

    for (const restrictedViewer of [VOLUNTEER, AUDITOR]) {
      const landlordsMod = createListCardModule({
        card: landlordsCard,
        blueprint: BLUEPRINT,
        model: mapHousingCardModel(landlordsCard, BLUEPRINT, {
          mode: 'sample',
          viewer: restrictedViewer,
        }),
      });
      expect(cardVisibility(landlordsMod.card, restrictedViewer)).toBe('full');

      const { unmount } = render(<CardHarness mod={landlordsMod} />);
      expect(screen.getByText('Alder Court Apartments')).toBeInTheDocument();
      expect(screen.getByText('Phone numbers: housing leads only')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Call / })).toBeNull();
      unmount();
    }
  });
});
