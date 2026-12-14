import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  FaceFigureView,
  FaceList,
  FaceNotes,
  HOME_ACCENT,
  HOME_CARD_GROUP,
  cardStateOf,
  cwForWorkspaceTab,
  type FaceListItem,
  type V8WorkspaceCw,
} from './homeCard';

describe('HOME_CARD_GROUP', () => {
  // The one group access.md shows in full at every tier. HomeCardPage.test proves a
  // volunteer is shown both of Home's own cards in full.
  it('is the group every member tier sees in full and maps workspace tabs to v8 cw keys', () => {
    expect(HOME_CARD_GROUP).toBe('programs');
    expect(HOME_ACCENT).toBeTruthy();
    const cases: Array<[string | null, V8WorkspaceCw]> = [
      ['financials:spending', 'finances'],
      ['finances', 'finances'],
      ['grants', 'grants'],
      ['donors:commitments', 'donors'],
      ['programs', 'programs'],
      ['events', 'programs'],
      [null, 'home'],
    ];
    for (const [tab, expected] of cases) {
      expect(cwForWorkspaceTab(tab)).toBe(expected);
    }
  });
});

describe('cardStateOf', () => {
  const retry = vi.fn();
  const open = vi.fn();
  const empty = { title: 'Nothing yet', action: { label: 'Open it', onClick: open } };
  it('turns a face model into the frame state, keeping the empty sentence and the door', () => {
    expect(cardStateOf({ state: 'loading' }, retry, empty)).toEqual({ status: 'loading' });
    expect(cardStateOf({ state: 'failed', sentence: 'Could not load.' }, retry, empty)).toEqual({
      status: 'error',
      retry,
    });
    expect(cardStateOf({ state: 'empty', sentence: 'Nothing yet.' }, retry, empty)).toEqual({
      status: 'empty',
      title: 'Nothing yet',
      message: 'Nothing yet.',
      action: empty.action,
    });
    expect(cardStateOf({ state: 'ready' }, retry, empty)).toEqual({ status: 'ready' });
  });
});

describe('face parts', () => {
  it('writes the figure as one phrase and marks a number that needs a person', () => {
    render(
      <FaceFigureView figure={{ value: 1234, unit: 'things' }} accent={HOME_ACCENT} needsPerson />,
    );
    const figure = screen.getByText('1,234').closest('p');
    expect(figure).toHaveTextContent('1,234things. Needs you.');
    expect(figure).toHaveAttribute('data-needs-person', 'true');
  });

  it('lists what it is given and says how many more are inside', () => {
    const items: FaceListItem[] = [
      { id: 'a', title: 'Sign the lease', meta: 'From a teammate' },
      { id: 'b', title: 'Thank Dana', meta: 'Donors', tone: 'problem' },
    ];
    render(<FaceList label="Waiting on you" items={items} hiddenCount={3} />);
    const list = screen.getByRole('list', { name: 'Waiting on you' });
    expect(list.children).toHaveLength(2);
    expect(list.children[1]).toHaveAttribute('data-tone', 'problem');
    expect(screen.getByText('3 more inside.')).toBeInTheDocument();
  });

  it('draws nothing for an empty list and no notes', () => {
    const { container } = render(
      <>
        <FaceList label="Nothing" items={[]} hiddenCount={0} />
        <FaceNotes notes={[]} />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('says one more inside, and each note once', () => {
    render(
      <>
        <FaceList label="One" items={[]} hiddenCount={1} />
        <FaceNotes notes={['Not counted here.', 'Set on each task.']} />
      </>,
    );
    expect(screen.getByText('One more inside.')).toBeInTheDocument();
    expect(screen.getByText('Not counted here.')).toBeInTheDocument();
    expect(screen.getByText('Set on each task.')).toBeInTheDocument();
  });
});
