import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilCardRenderer } from './PhilCardRenderer';
import { readChangeSet, UNREADABLE_NOTE } from './PhilChangeRows';
import type { PhilCard } from '@/types/philEnvelope';

/** A staged campaign visibility edit, as Edge projects it (lamChangeCard.ts). */
function changeCard(change: Record<string, unknown>): PhilCard {
  return {
    id: 'lam-card-0-assistant-action-set-campaign-map-visibility',
    kind: 'form',
    title: 'Update Campaign Map Visibility',
    summary: 'Stage set_campaign_map_visibility for approval. Review what changes below.',
    fields: [{ key: 'campaign_id', label: 'Campaign ID', type: 'text', value: 'c1' }],
    data: { target: 'set_campaign_map_visibility', change },
  };
}

describe('PhilChangeRows', () => {
  it('strikes the old value, labels the arrow "changes to", and bolds the new value', () => {
    render(
      <PhilCardRenderer
        card={changeCard({
          rows: [{ label: 'Campaign on the Discovery Map', from: 'Hidden', to: 'Shown' }],
          unchanged: 'The campaign itself stays the same.',
        })}
      />,
    );
    const row = screen.getByTestId('phil-change-row');
    const from = within(row).getByTestId('phil-change-from');
    expect(from.tagName).toBe('S');
    expect(from).toHaveTextContent('Hidden');
    expect(within(row).getByRole('img', { name: 'changes to' })).toBeInTheDocument();
    const to = within(row).getByTestId('phil-change-to');
    expect(to.tagName).toBe('STRONG');
    expect(to).toHaveTextContent('Shown');
    expect(screen.getByRole('list', { name: 'What changes' })).toBeInTheDocument();
    expect(screen.getByTestId('phil-change-unchanged')).toHaveTextContent(
      'The campaign itself stays the same.',
    );
    expect(screen.queryByTestId('phil-change-unreadable')).toBeNull();
  });

  it('shows only the new value, and says so, when the current value could not be read', () => {
    render(
      <PhilCardRenderer
        card={changeCard({
          rows: [{ label: 'Organization on the Discovery Map', from: null, to: 'Shown' }],
          currentUnreadable: true,
        })}
      />,
    );
    expect(screen.queryByTestId('phil-change-from')).toBeNull();
    expect(screen.queryByRole('img', { name: 'changes to' })).toBeNull();
    expect(screen.getByTestId('phil-change-to')).toHaveTextContent('Shown');
    expect(screen.getByTestId('phil-change-unreadable')).toHaveTextContent(UNREADABLE_NOTE);
  });

  it('renders no change rows for an ordinary card', () => {
    render(<PhilCardRenderer card={{ id: 'x', kind: 'form', title: 'Create Event' }} />);
    expect(screen.queryByTestId('phil-change-rows')).toBeNull();
  });

  it('reads the change set defensively', () => {
    expect(readChangeSet(undefined)).toBeNull();
    expect(readChangeSet({ change: 'nope' })).toBeNull();
    expect(readChangeSet({ change: { rows: [{ label: 'x' }] } })).toBeNull();
    expect(readChangeSet({ change: { rows: [{ label: 'A', from: 3, to: 'B' }] } })).toEqual({
      rows: [{ label: 'A', from: null, to: 'B' }],
    });
  });
});
