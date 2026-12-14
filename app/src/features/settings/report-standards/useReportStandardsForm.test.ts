import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { draftFrom, patchFrom, useReportStandardsForm } from './useReportStandardsForm';

const updateNonprofit = vi.fn();
vi.mock('@api', () => ({
  dashboardApi: {
    updateNonprofit: (...args: unknown[]) => updateNonprofit(...args),
  },
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));

const ORG = {
  id: 'aa8145c3',
  name: 'Riverbend Community Kitchen',
  ein: '00-0000000',
  mailing_address: '412 River Road, Suite 2',
  city: 'Riverbend',
  state: 'CO',
  postal_code: '80401',
  // Owned by Organization profile and the Giving Map: never in the patch.
  contact_phone: '(303) 555-0142',
  website_url: 'https://riverbend.example',
  logo_url: 'https://cdn.example/logo.png',
  report_standards: {
    preparer: { name: 'A. Rivera', title: 'Finance Manager' },
    footer: { unaudited: false },
  },
};

beforeEach(() => {
  updateNonprofit.mockReset();
  updateNonprofit.mockResolvedValue({ error: null });
  toast.error.mockReset();
});

describe('draftFrom / patchFrom', () => {
  it('seeds the draft from the columns and the bag, defaults filled', () => {
    const draft = draftFrom(ORG);
    expect(draft.ein).toBe('00-0000000');
    expect(draft.city).toBe('Riverbend');
    expect(draft.preparerName).toBe('A. Rivera');
    expect(draft.reviewerName).toBe('');
    expect(draft.unaudited).toBe(false);
    expect(draft.estimatesLabeled).toBe(true);
    expect(draft.pageSize).toBe('letter');
  });

  it('patches only the owned columns and the bag, blanks as null', () => {
    const patch = patchFrom({ ...draftFrom(ORG), postal_code: '  ', signerName: ' J. Whitfield ' });
    expect(Object.keys(patch).sort()).toEqual(
      ['city', 'ein', 'mailing_address', 'postal_code', 'report_standards', 'state'].sort(),
    );
    expect(patch.postal_code).toBeNull();
    expect(patch).not.toHaveProperty('contact_phone');
    expect(patch).not.toHaveProperty('website_url');
    expect(patch).not.toHaveProperty('logo_url');
    const bag = patch.report_standards as Record<string, unknown>;
    expect(bag.signer).toEqual({ name: 'J. Whitfield', title: '' });
    expect(bag.footer).toEqual({
      unaudited: false,
      estimatesLabeled: true,
      taxExemptLine: true,
      pageNumbers: true,
      draftWatermark: true,
    });
  });
});

describe('useReportStandardsForm', () => {
  it('is clean until a field changes, then saves the patch and refreshes', async () => {
    const onRefresh = vi.fn();
    const { result } = renderHook(() => useReportStandardsForm(ORG, { onRefresh }));
    expect(result.current.dirty).toBe(false);

    act(() => result.current.setField('reviewerName', 'M. Okafor'));
    act(() => result.current.setField('draftWatermark', false));
    expect(result.current.dirty).toBe(true);

    await act(() => result.current.save());
    await waitFor(() => expect(result.current.saved).toBe(true));
    expect(updateNonprofit).toHaveBeenCalledTimes(1);
    const [id, patch] = updateNonprofit.mock.calls[0] as [string, Record<string, unknown>];
    expect(id).toBe('aa8145c3');
    const bag = patch.report_standards as {
      reviewer: { name: string };
      footer: { draftWatermark: boolean };
    };
    expect(bag.reviewer.name).toBe('M. Okafor');
    expect(bag.footer.draftWatermark).toBe(false);
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('reports a failed save through the toast and stays dirty', async () => {
    updateNonprofit.mockResolvedValueOnce({ error: new Error('nope') });
    const { result } = renderHook(() => useReportStandardsForm(ORG));
    act(() => result.current.setField('ein', '11-1111111'));
    await act(() => result.current.save());
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(result.current.saved).toBe(false);
    expect(result.current.dirty).toBe(true);
  });

  it('does not save without an organization id', async () => {
    const { result } = renderHook(() => useReportStandardsForm({ ...ORG, id: undefined }));
    act(() => result.current.setField('city', 'Elsewhere'));
    await act(() => result.current.save());
    expect(updateNonprofit).not.toHaveBeenCalled();
  });

  it('re-seeds when the record changes and discards local edits on reset', () => {
    const { result, rerender } = renderHook(
      ({ org }: { org: Record<string, unknown> }) => useReportStandardsForm(org),
      { initialProps: { org: ORG } },
    );
    act(() => result.current.setField('city', 'Draft City'));
    act(() => result.current.reset());
    expect(result.current.draft.city).toBe('Riverbend');
    rerender({ org: { ...ORG, id: 'other', city: 'Boulder' } });
    expect(result.current.draft.city).toBe('Boulder');
    expect(result.current.dirty).toBe(false);
  });
});
