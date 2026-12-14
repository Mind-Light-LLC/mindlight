import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: () => ({ select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) }),
    },
  },
}));
vi.mock('@features/phil', () => ({ DASHBOARD_TAB_ACCENTS: { volunteers: '#7c3aed' } }));
vi.mock('@components/ui/GooglePlacesInput', () => ({
  default: ({ placeholder }: { placeholder?: string }) => (
    <input aria-label="Location search" placeholder={placeholder} readOnly />
  ),
}));

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
});

afterEach(() => vi.clearAllMocks());

import { VolunteerOpportunityBlueprintSheet } from './VolunteerOpportunityBlueprintSheet';

type SheetProps = React.ComponentProps<typeof VolunteerOpportunityBlueprintSheet>;

function renderSheet(overrides: Partial<SheetProps> = {}) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const utils = render(
    <VolunteerOpportunityBlueprintSheet open onClose={vi.fn()} onSave={onSave} {...overrides} />,
  );
  return { onSave, ...utils };
}

const primary = () => screen.getByTestId('blueprint-primary');

describe('VolunteerOpportunityBlueprintSheet', () => {
  it('mounts the blueprint sheet, not a centred modal', () => {
    renderSheet();
    expect(screen.getByTestId('volunteer-opportunity-blueprint-sheet')).toBeTruthy();
    expect(screen.getByTestId('blueprint-composer')).toBeTruthy();
    expect(screen.getByTestId('blueprint-preview-pane')).toBeTruthy();
  });

  it('shows every section at once rather than one wizard step', () => {
    renderSheet();
    for (const label of ['Identity', 'What it is', 'Where', 'When', 'Who you need', 'Who to ask']) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    }
  });

  it('previews the real record card as the draft is typed', () => {
    renderSheet();
    fireEvent.change(screen.getByRole('textbox', { name: 'Opportunity title' }), {
      target: { value: 'Saturday Food Pantry' },
    });
    const preview = screen.getByTestId('volunteer-opportunity-draft-preview');
    expect(preview.textContent).toContain('Saturday Food Pantry');
  });

  it('refuses to save an untitled draft and names the fields', async () => {
    const { onSave } = renderSheet();
    fireEvent.click(primary());
    await waitFor(() => expect(screen.getByText('Opportunity title is required.')).toBeTruthy());
    expect(screen.getByText('Category is required.')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves the create payload once the draft validates', async () => {
    const { onSave } = renderSheet();
    fireEvent.change(screen.getByRole('textbox', { name: 'Opportunity title' }), {
      target: { value: 'Saturday Food Pantry' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Food Bank/ }));
    fireEvent.click(primary());

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0]).toMatchObject({
      title: 'Saturday Food Pantry',
      category: 'food_bank',
      icon: '🍽️',
      status: 'active',
      volunteers_needed: 5,
    });
    // The caller adds the org; the contract never invents one.
    expect(onSave.mock.calls[0][0]).not.toHaveProperty('nonprofit_id');
  });

  it('picking a category seeds the icon the card renders', async () => {
    const { onSave } = renderSheet();
    fireEvent.change(screen.getByRole('textbox', { name: 'Opportunity title' }), {
      target: { value: 'Park cleanup' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Community Cleanup/ }));
    fireEvent.click(primary());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].icon).toBe('🌲');
  });

  it('keeps the draft on screen when the save fails', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('duplicate key'));
    render(<VolunteerOpportunityBlueprintSheet open onClose={vi.fn()} onSave={onSave} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Opportunity title' }), {
      target: { value: 'Saturday Food Pantry' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Food Bank/ }));
    fireEvent.click(primary());

    await waitFor(() =>
      expect(screen.getByTestId('blueprint-error').textContent).toBe('duplicate key'),
    );
    expect(
      (screen.getByRole('textbox', { name: 'Opportunity title' }) as HTMLInputElement).value,
    ).toBe('Saturday Food Pantry');
  });

  it('swaps the location search for a note when the shift is remote', () => {
    renderSheet();
    expect(screen.getByLabelText('Location search')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Virtual \/ Remote/ }));
    expect(screen.queryByLabelText('Location search')).toBeNull();
  });

  it('renders no Why now strip for an org with no volunteer history', () => {
    renderSheet();
    expect(screen.queryByTestId('why-now-strip')).toBeNull();
  });

  it('offers the org its own past postings, and clears their dates when reused', async () => {
    const { onSave } = renderSheet({
      nonprofitId: 'org-1',
      opportunities: [
        {
          id: 'opp-1',
          title: 'Saturday Food Pantry',
          category: 'food_bank',
          status: 'active',
          volunteers_needed: 12,
          volunteers_filled: 3,
          start_date: new Date(2026, 0, 4, 9, 0).toISOString(),
        },
      ],
    });

    await waitFor(() => expect(screen.getByTestId('why-now-strip')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Saturday Food Pantry' }));
    fireEvent.click(primary());

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const payload = onSave.mock.calls[0][0];
    expect(payload.title).toBe('Saturday Food Pantry');
    expect(payload.volunteers_needed).toBe(12);
    // January's date must not ride along into the new posting.
    expect(payload.start_date).toBeNull();
  });

  it('counts the open spots across active postings as a real fact', async () => {
    renderSheet({
      nonprofitId: 'org-1',
      opportunities: [
        { id: 'a', title: 'A', status: 'active', volunteers_needed: 10, volunteers_filled: 4 },
        { id: 'b', title: 'B', status: 'draft', volunteers_needed: 8, volunteers_filled: 0 },
      ],
    });
    await waitFor(() => expect(screen.getByTestId('why-now-strip')).toBeTruthy());
    const strip = screen.getByTestId('why-now-strip');
    expect(strip.textContent).toContain('6');
    expect(strip.textContent).toContain('spots still open');
  });
});

describe('create-only surface', () => {
  it('labels the action for creation, with no edit mode to mislabel it', () => {
    renderSheet();
    expect(primary().textContent).toBe('Create opportunity');
    expect(screen.getByLabelText('Create a volunteer opportunity')).toBeTruthy();
  });
});
