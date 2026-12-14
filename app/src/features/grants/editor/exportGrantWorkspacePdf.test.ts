import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GrantSection } from '../hooks/useGrantSections';

vi.mock('@api', () => ({
  grantDataTablesApi: {
    get: vi.fn(),
  },
}));

import { grantDataTablesApi } from '@api';
import { exportGrantWorkspacePdf } from './exportGrantWorkspacePdf';

function makeSection(overrides: Partial<GrantSection>): GrantSection {
  return {
    id: 'sec-1',
    application_id: 'app-1',
    nonprofit_id: 'np-1',
    order_index: 1,
    title: 'Statement of need',
    question_text: null,
    draft_content: 'Serving 200 households.',
    page_limit: null,
    char_limit: null,
    kind: 'narrative',
    status: 'done',
    source_context: null,
    approved_by: null,
    approved_at: null,
    created_at: '2026-06-01T00:00:00Z',
    updated_at: '2026-06-01T00:00:00Z',
    ...overrides,
  };
}

describe('exportGrantWorkspacePdf', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns ok: false when the print window is blocked', async () => {
    const res = await exportGrantWorkspacePdf({
      sections: [],
      grantName: 'Youth Grant',
      nonprofitId: 'np-1',
      nonprofitName: 'Narika',
      openWindow: () => null,
    });
    expect(res).toEqual({
      ok: false,
      error: 'Popup blocked. Allow popups to export the PDF.',
    });
  });

  it('orders narrative and data_table sections, writes the combined HTML packet, and closes the print document', async () => {
    vi.mocked(grantDataTablesApi.get).mockResolvedValue({
      data: {
        columns: [
          { key: 'item', label: 'Line Item', type: 'text' },
          { key: 'cost', label: 'Amount', type: 'currency', totals: true },
        ],
        rows: [{ item: { raw: 'Caseworkers' }, cost: { raw: '30000' } }],
      } as never,
      error: null,
    });

    let writtenHtml = '';
    const closeSpy = vi.fn();
    const fakeWindow = {
      document: {
        write: (html: string) => {
          writtenHtml += html;
        },
        close: closeSpy,
      },
    } as unknown as Window;

    const res = await exportGrantWorkspacePdf({
      sections: [
        makeSection({ id: 'sec-budget', order_index: 2, title: 'Budget', kind: 'data_table' }),
        makeSection({
          id: 'sec-need',
          order_index: 1,
          title: 'Statement of need',
          draft_content: 'Narrative body for need.',
        }),
      ],
      grantName: 'Survivor Support Grant',
      funderName: 'California Wellness Foundation',
      deadline: '2026-11-30',
      amountRequested: '$30,000',
      documentChecklist: [{ name: 'IRS Determination Letter', required: true, status: 'Ready' }],
      nonprofitId: 'np-1',
      nonprofitName: 'Narika',
      openWindow: () => fakeWindow,
    });

    expect(res).toEqual({ ok: true });
    expect(grantDataTablesApi.get).toHaveBeenCalledWith('sec-budget');
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(writtenHtml).toContain('Survivor Support Grant');
    expect(writtenHtml).toContain('California Wellness Foundation');
    expect(writtenHtml).toContain('$30,000');
    expect(writtenHtml).toContain('Narrative body for need.');
    expect(writtenHtml).toContain('Caseworkers');
    expect(writtenHtml).toContain('IRS Determination Letter');
    expect(writtenHtml.indexOf('1. Statement of need')).toBeLessThan(
      writtenHtml.indexOf('2. Budget'),
    );
  });
});
