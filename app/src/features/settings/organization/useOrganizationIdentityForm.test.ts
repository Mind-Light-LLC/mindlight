import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useOrganizationIdentityForm } from './useOrganizationIdentityForm';

const updateNonprofit = vi.fn();
vi.mock('@api', () => ({
  dashboardApi: {
    updateNonprofit: (...args: unknown[]) => updateNonprofit(...args),
  },
}));
// The receipt door (DR-007), mocked at the module boundary so the assertion is
// about which receipt the hook asks for, not how Toast.tsx paints it.
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));

const ORG = {
  id: 'aa8145c3',
  name: 'All Peoples Community Center',
  executive_director_name: 'Jane Rivera',
  executive_director_email: 'jane@example.org',
  contact_email: '',
  contact_phone: '',
  // Fields this form does not own must never appear in the patch.
  description: 'A mission statement',
  ein: '95-1234567',
};

beforeEach(() => {
  updateNonprofit.mockReset();
  updateNonprofit.mockResolvedValue({ error: null });
  toast.error.mockReset();
});

describe('useOrganizationIdentityForm', () => {
  it('seeds the draft from the nonprofit record', () => {
    const { result } = renderHook(() => useOrganizationIdentityForm(ORG));
    expect(result.current.draft.name).toBe('All Peoples Community Center');
    expect(result.current.draft.executive_director_name).toBe('Jane Rivera');
    expect(result.current.dirty).toBe(false);
  });

  it('treats a missing record as empty rather than throwing', () => {
    const { result } = renderHook(() => useOrganizationIdentityForm(null));
    expect(result.current.draft.name).toBe('');
    expect(result.current.dirty).toBe(false);
  });

  // The workspace resolves after mount, so a form that kept its initial empty
  // draft would blank the record on the next save.
  it('re-seeds when the nonprofit resolves after mount', async () => {
    const { result, rerender } = renderHook(({ np }) => useOrganizationIdentityForm(np), {
      initialProps: { np: null as Record<string, unknown> | null },
    });
    expect(result.current.draft.name).toBe('');

    rerender({ np: ORG });
    await waitFor(() => expect(result.current.draft.name).toBe('All Peoples Community Center'));
    expect(result.current.dirty).toBe(false);
  });

  it('tracks dirty as fields change and back again', () => {
    const { result } = renderHook(() => useOrganizationIdentityForm(ORG));

    act(() => result.current.setField('contact_phone', '555'));
    expect(result.current.dirty).toBe(true);

    act(() => result.current.setField('contact_phone', ''));
    expect(result.current.dirty).toBe(false);
  });

  it('reports a blank name as an error and refuses to save', async () => {
    const { result } = renderHook(() => useOrganizationIdentityForm(ORG));

    act(() => result.current.setField('name', '   '));
    expect(result.current.nameError).toBeTruthy();

    await act(async () => result.current.save());
    expect(updateNonprofit).not.toHaveBeenCalled();
  });

  it('writes only the identity fields, trimmed, blanks as null', async () => {
    const { result } = renderHook(() => useOrganizationIdentityForm(ORG));

    act(() => result.current.setField('name', '  All Peoples Community Center  '));
    act(() => result.current.setField('contact_email', ' hello@example.org '));
    await act(async () => result.current.save());

    expect(updateNonprofit).toHaveBeenCalledTimes(1);
    const [id, patch] = updateNonprofit.mock.calls[0];
    expect(id).toBe('aa8145c3');
    expect(patch).toEqual({
      name: 'All Peoples Community Center',
      executive_director_name: 'Jane Rivera',
      executive_director_email: 'jane@example.org',
      contact_email: 'hello@example.org',
      contact_phone: null,
    });
    // Fields owned by the public profile editor stay untouched.
    expect(patch).not.toHaveProperty('description');
    expect(patch).not.toHaveProperty('ein');
  });

  it('never sends name as null even when everything else blanks', async () => {
    const { result } = renderHook(() => useOrganizationIdentityForm(ORG));
    act(() => result.current.setField('executive_director_name', ''));
    await act(async () => result.current.save());

    const [, patch] = updateNonprofit.mock.calls[0];
    expect(patch.name).toBe('All Peoples Community Center');
    expect(patch.executive_director_name).toBeNull();
  });

  it('refreshes the parent so the rail and public profile pick the change up', async () => {
    const onRefresh = vi.fn();
    const { result } = renderHook(() => useOrganizationIdentityForm(ORG, { onRefresh }));

    act(() => result.current.setField('name', 'New Name'));
    await act(async () => result.current.save());

    expect(onRefresh).toHaveBeenCalled();
    expect(result.current.saved).toBe(true);
  });

  it('reports a failed save and does not claim success', async () => {
    updateNonprofit.mockResolvedValue({ error: new Error('rls') });
    const onRefresh = vi.fn();
    const { result } = renderHook(() => useOrganizationIdentityForm(ORG, { onRefresh }));

    act(() => result.current.setField('name', 'New Name'));
    await act(async () => result.current.save());

    expect(toast.error).toHaveBeenCalledWith('Could not save those organization details.');
    expect(result.current.saved).toBe(false);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('does nothing without a nonprofit id', async () => {
    const { result } = renderHook(() => useOrganizationIdentityForm({ name: 'No id' }));
    act(() => result.current.setField('name', 'Changed'));
    await act(async () => result.current.save());
    expect(updateNonprofit).not.toHaveBeenCalled();
  });

  // A React parent rebuilds its `nonprofit` object on most renders. Keying the
  // re-seed on object identity made that an infinite render loop, which OOM
  // killed the test worker rather than failing an assertion.
  it('does not re-seed when the record is a fresh object holding the same values', () => {
    const { result, rerender } = renderHook(({ np }) => useOrganizationIdentityForm(np), {
      initialProps: { np: { ...ORG } },
    });

    act(() => result.current.setField('contact_phone', '555-0100'));
    expect(result.current.dirty).toBe(true);

    // Same values, new object identity, exactly what a parent re-render does.
    rerender({ np: { ...ORG } });

    expect(result.current.draft.contact_phone).toBe('555-0100');
    expect(result.current.dirty).toBe(true);
  });

  it('re-seeds and drops the edit when the record actually changes underneath', () => {
    const { result, rerender } = renderHook(({ np }) => useOrganizationIdentityForm(np), {
      initialProps: { np: { ...ORG } },
    });

    act(() => result.current.setField('contact_phone', '555-0100'));
    rerender({ np: { ...ORG, name: 'Renamed Elsewhere' } });

    expect(result.current.draft.name).toBe('Renamed Elsewhere');
    expect(result.current.dirty).toBe(false);
  });

  it('discards edits back to the record', () => {
    const { result } = renderHook(() => useOrganizationIdentityForm(ORG));
    act(() => result.current.setField('name', 'Changed'));
    act(() => result.current.reset());

    expect(result.current.draft.name).toBe('All Peoples Community Center');
    expect(result.current.dirty).toBe(false);
  });
});
