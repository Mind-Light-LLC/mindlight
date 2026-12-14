import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { EditableCard, GenesisCannotShow } from './genesisTypes';
import { StarterCardList } from './StarterCardList';

const CARDS: readonly EditableCard[] = [
  {
    key: 'households-searching',
    title: 'Households searching',
    reason: 'Shows how many households sit at each step.',
    source: { kind: 'record', page: 'programs', fromLabel: 'Case Management' },
    spec: { kind: 'view', dataset: 'cases_caseload', mark: 'funnel' },
    checked: true,
    origin: 'phil',
  },
  {
    key: 'grants-paying',
    title: 'Grants paying for placements',
    reason: 'Shows which grants cover each placement.',
    source: {
      kind: 'record',
      page: 'grants',
      fromLabel: 'Grants',
      count: { value: 3, noun: 'awards' },
    },
    spec: { kind: 'view', dataset: 'grants_portfolio', mark: 'sankey' },
    checked: true,
    origin: 'phil',
  },
];

const CANNOT_SHOW: readonly GenesisCannotShow[] = [
  {
    topic: 'Unit inspections',
    reason: 'no_data_source',
    detail: 'No record holds unit inspections yet.',
  },
];

describe('StarterCardList', () => {
  it('renders loading SurfaceState skeleton while proposing', () => {
    render(
      <StarterCardList
        workspaceName="Housing"
        previewVars={{}}
        loading
        hasProposal={false}
        cards={[]}
        cannotShow={[]}
        legacyStarterTitles={['Sign-ups to place']}
        customListsEnabled={false}
        onToggleCard={vi.fn()}
        onCreateList={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('Phil is reading your description.')).toBeInTheDocument();
  });

  it('renders legacy starter chips while idle', () => {
    render(
      <StarterCardList
        workspaceName="Housing"
        previewVars={{}}
        loading={false}
        hasProposal={false}
        cards={[]}
        cannotShow={[]}
        legacyStarterTitles={['Sign-ups to place', 'Program budgets']}
        customListsEnabled={false}
        onToggleCard={vi.fn()}
        onCreateList={vi.fn()}
      />,
    );

    expect(screen.getByText('Starter widgets for Housing')).toBeInTheDocument();
    expect(screen.getByText('Sign-ups to place')).toBeInTheDocument();
  });

  it('renders proposed cards, counts, source tags, reason, and disabled cannot-show action when customLists is false', () => {
    const onToggleCard = vi.fn();
    const onCreateList = vi.fn();
    render(
      <StarterCardList
        workspaceName="Housing Placements"
        previewVars={{}}
        loading={false}
        hasProposal
        cards={CARDS}
        cannotShow={CANNOT_SHOW}
        legacyStarterTitles={[]}
        customListsEnabled={false}
        onToggleCard={onToggleCard}
        onCreateList={onCreateList}
      />,
    );

    expect(screen.getByText('Starter cards for Housing Placements')).toBeInTheDocument();
    expect(screen.getByTestId('genesis-starters-count')).toHaveTextContent(
      '2 ready, 1 needs a list',
    );
    expect(screen.getByText('From Case Management')).toBeInTheDocument();
    expect(screen.getByText('From Grants, 3 awards')).toBeInTheDocument();

    const row = screen.getByTestId('genesis-card-households-searching');
    expect(row).toHaveAccessibleDescription('Shows how many households sit at each step.');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Households searching' }));
    expect(onToggleCard).toHaveBeenCalledWith('households-searching', false);

    const createListBtn = screen.getByRole('button', {
      name: 'Create a list for Unit inspections',
    });
    expect(createListBtn).toBeDisabled();
    expect(createListBtn).toHaveAttribute('title', 'Lists are not available yet.');
  });

  it('invokes onCreateList when customLists is enabled', () => {
    const onCreateList = vi.fn();
    render(
      <StarterCardList
        workspaceName="Housing Placements"
        previewVars={{}}
        loading={false}
        hasProposal
        cards={CARDS}
        cannotShow={CANNOT_SHOW}
        legacyStarterTitles={[]}
        customListsEnabled
        onToggleCard={vi.fn()}
        onCreateList={onCreateList}
      />,
    );

    const btn = screen.getByRole('button', { name: 'Create a list for Unit inspections' });
    expect(btn).not.toBeDisabled();
    fireEvent.click(btn);
    expect(onCreateList).toHaveBeenCalledWith('Unit inspections');
  });
});
