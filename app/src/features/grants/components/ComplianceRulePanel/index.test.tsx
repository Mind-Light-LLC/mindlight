import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const setSectionStatus = vi.fn();
vi.mock('@api', () => ({
  grantsApi: {
    setSectionStatus: (...args: unknown[]) => setSectionStatus(...args),
    listSections: vi.fn().mockResolvedValue({ data: [], error: null }),
  },
}));

import { ComplianceRulePanel } from './index';
import type { GrantSection } from '../../hooks/useGrantSections';

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
};

const makeSection = (overrides?: Partial<GrantSection>): GrantSection =>
  ({
    id: 'sec-fmt',
    application_id: 'app-1',
    nonprofit_id: 'np-1',
    order_index: 0,
    title: 'One IJ Per Site',
    question_text: 'Submit a separate Investment Justification for each physical site.',
    draft_content: null,
    page_limit: null,
    char_limit: null,
    kind: 'formatting',
    status: 'not_started',
    source_context: 'Applicants must submit one IJ per site, not one per organization.',
    approved_by: null,
    approved_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }) as GrantSection;

describe('ComplianceRulePanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSectionStatus.mockResolvedValue({ data: { id: 'sec-fmt' }, error: null });
  });

  it('shows the rule and its verbatim source, with no writing surface', () => {
    render(<ComplianceRulePanel section={makeSection()} />, { wrapper: createWrapper() });

    expect(screen.getByText('One IJ Per Site')).toBeInTheDocument();
    expect(screen.getByText(/separate Investment Justification/)).toBeInTheDocument();
    expect(screen.getByTestId('compliance-rule-source')).toHaveTextContent(
      'one IJ per site, not one per organization',
    );
    // The whole point: a rule is read, not written.
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('acknowledges the rule by setting status, never by touching approval', async () => {
    render(<ComplianceRulePanel section={makeSection()} />, { wrapper: createWrapper() });

    await userEvent.click(screen.getByRole('button', { name: /mark as reviewed/i }));

    await waitFor(() => expect(setSectionStatus).toHaveBeenCalledTimes(1));
    expect(setSectionStatus).toHaveBeenCalledWith('sec-fmt', 'done');
  });

  it('surfaces a failed write instead of implying it saved', async () => {
    // @api resolves { data, error } and never throws, so a bare await would show
    // a success state on a rejected write.
    setSectionStatus.mockResolvedValue({ data: null, error: { message: 'denied' } });
    render(<ComplianceRulePanel section={makeSection()} />, { wrapper: createWrapper() });

    await userEvent.click(screen.getByRole('button', { name: /mark as reviewed/i }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByTestId('compliance-rule-acknowledged')).not.toBeInTheDocument();
  });

  it('reads as acknowledged once the section is done', () => {
    render(<ComplianceRulePanel section={makeSection({ status: 'done' })} />, {
      wrapper: createWrapper(),
    });

    expect(screen.getByTestId('compliance-rule-acknowledged')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /mark as reviewed/i })).not.toBeInTheDocument();
  });
});
