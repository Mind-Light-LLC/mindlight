/**
 * The volunteer rate save, which used to say "Saved!" whether or not it was.
 *
 * The old handler awaited the upsert and never destructured its result, so a
 * write RLS refused still flipped the button while the database kept the old
 * rate. The org then priced every volunteer hour off a number it could see on
 * screen and did not have. These two pin the receipt in both directions.
 */

import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const save = vi.fn();
const get = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock('@api', () => ({
  volunteerValueSettingsApi: {
    get: (...args: unknown[]) => get(...args),
    save: (...args: unknown[]) => save(...args),
  },
}));

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: () => ({
        select: () => ({
          eq: () => Promise.resolve({ data: [], count: 0, error: null }),
        }),
      }),
    },
  },
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: toastSuccess, error: toastError }),
}));

import ValueCalculatorSubtab from './ValueCalculatorSubtab';

beforeEach(() => {
  save.mockReset();
  get.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
  get.mockResolvedValue({ data: null, error: null });
});

async function renderAndSave() {
  render(<ValueCalculatorSubtab nonprofit={{ id: 'org-1' }} />);
  const button = await screen.findByRole('button', { name: /save/i });
  await act(async () => {
    fireEvent.click(button);
  });
  return button;
}

describe('volunteer value settings save', () => {
  it('does not report saved when the write was refused', async () => {
    save.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    await renderAndSave();
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(toastError).toHaveBeenCalledWith(expect.stringContaining('permission denied'));
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(screen.queryByText(/saved!/i)).toBeNull();
  });

  it('acknowledges a write that landed', async () => {
    save.mockResolvedValue({ data: { id: 'row-1' }, error: null });
    await renderAndSave();
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    expect(toastError).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledWith('org-1', expect.objectContaining({ national_rate: 31.8 }));
  });
});
