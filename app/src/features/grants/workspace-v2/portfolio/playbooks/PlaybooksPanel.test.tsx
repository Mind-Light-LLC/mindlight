import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PhilGrantPlaybookRow } from '@api';
import { queryKeys } from '@lib/queryKeys';
import PlaybooksPanel from './PlaybooksPanel';

const mockListActive = vi.fn();
vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  listActiveGrantPlaybooks: () => mockListActive(),
}));

const body =
  'Published introduction.\n\n1. Decompose before drafting. Read the NOFO.\n\n4. Needs statement. Use community records.\n\n5. Program design. Measure outcomes.\n\n6. Budget. Cost every activity.\n\n8. Voice and evidence. Cite claims.\n\n10. New guidance. Keep this addition.';
function playbook(overrides: Partial<PhilGrantPlaybookRow> = {}): PhilGrantPlaybookRow {
  return {
    id: 'guide-a',
    slug: 'grant-writing',
    version: 3,
    title: 'Grant writing guidance',
    body,
    is_active: true,
    created_by: null,
    created_at: '2026-06-25T00:00:00.000Z',
    updated_at: '2026-06-25T00:00:00.000Z',
    ...overrides,
  };
}

function renderPanel(cached?: PhilGrantPlaybookRow[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (cached) client.setQueryData(queryKeys.grants.playbooks('org1'), cached, { updatedAt: 1 });
  const result = render(
    <QueryClientProvider client={client}>
      <PlaybooksPanel nonprofitId="org1" />
    </QueryClientProvider>,
  );
  return { ...result, client };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('Grant Guide', () => {
  it('shows source-linked chapters and preserves the complete original', async () => {
    mockListActive.mockResolvedValue([playbook()]);
    renderPanel();
    expect(
      await screen.findByRole('heading', { name: 'Is this the right opportunity?' }),
    ).toBeVisible();
    expect(screen.getAllByRole('tab')).toHaveLength(6);
    expect(screen.getByText('Version 3')).toBeVisible();
    const budget = screen.getByRole('tab', { name: 'Budget' });
    fireEvent.click(budget);
    expect(budget).toHaveAttribute('aria-selected', 'true');
    expect(within(screen.getByRole('tabpanel')).getByText('Cost every activity.')).toBeVisible();
    expect(screen.getByText('Source §6')).toBeVisible();
    fireEvent.click(screen.getByText('Read the complete source'));
    expect(
      screen.getByText((_, element) => element?.tagName === 'PRE' && element.textContent === body),
    ).toBeVisible();
    fireEvent.click(screen.getByText('Additional guidance from this source (1)'));
    expect(screen.getByText('10. New guidance. Keep this addition.')).toBeVisible();
  });

  it('supports roving keyboard focus, wrapping, and Home/End', async () => {
    mockListActive.mockResolvedValue([playbook()]);
    renderPanel();
    const fit = await screen.findByRole('tab', { name: 'Fit' });
    fit.focus();
    fireEvent.keyDown(fit, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Need' })).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'What does your community need?' })).toBeVisible();
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Review' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(fit).toHaveFocus();
    fireEvent.keyDown(fit, { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'Review' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(fit).toHaveFocus();
    expect(screen.getAllByRole('tab').filter((tab) => tab.tabIndex === 0)).toHaveLength(1);
    for (const tab of screen.getAllByRole('tab')) {
      expect(document.getElementById(tab.getAttribute('aria-controls') ?? '')).toBeInTheDocument();
    }
  });

  it('keeps additional published documents reachable and shows their full text', async () => {
    mockListActive.mockResolvedValue([
      playbook(),
      playbook({
        id: 'b',
        slug: 'budget-notes',
        title: 'Budget narrative',
        body: 'Tie every dollar to a deliverable.',
      }),
    ]);
    renderPanel();
    fireEvent.click(await screen.findByRole('combobox', { name: 'Guidance source' }));
    fireEvent.click(screen.getByRole('option', { name: 'Budget narrative' }));
    expect(screen.getByRole('heading', { name: 'Budget narrative' })).toBeVisible();
    expect(screen.getByText('Tie every dollar to a deliverable.')).toBeVisible();
    expect(screen.queryByRole('tablist', { name: 'Grant guide chapters' })).toBeNull();
  });

  it('distinguishes loading from an empty published library', async () => {
    mockListActive.mockReturnValue(new Promise<PhilGrantPlaybookRow[]>(() => {}));
    renderPanel();
    expect(screen.getByLabelText('Loading the grant guidance')).toBeInTheDocument();
    expect(screen.queryByText('No guidance published yet')).toBeNull();
  });

  it('renders an honest empty state', async () => {
    mockListActive.mockResolvedValue([]);
    renderPanel();
    expect(await screen.findByText('No guidance published yet')).toBeVisible();
    expect(screen.queryByTestId('playbook-card')).toBeNull();
  });

  it('shows failed reads separately and lets the user retry', async () => {
    mockListActive.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce([playbook()]);
    renderPanel();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The grant guidance could not load.',
    );
    expect(screen.queryByText('No guidance published yet')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('tab', { name: 'Fit' })).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('labels cached guidance after a failed refresh without hiding it', async () => {
    mockListActive.mockRejectedValue(new Error('offline'));
    renderPanel([playbook()]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Showing the last loaded version.');
    expect(screen.getByRole('tab', { name: 'Fit' })).toBeVisible();
    expect(screen.queryByText('No guidance published yet')).toBeNull();
  });

  it('renders source markup as literal text, never HTML', async () => {
    mockListActive.mockResolvedValue([playbook({ body: '<script>alert(1)</script> plain body' })]);
    renderPanel();
    expect(await screen.findByText('<script>alert(1)</script> plain body')).toBeVisible();
    expect(document.querySelector('script')).toBeNull();
  });

  it('falls back to another published source when the selected document disappears', async () => {
    mockListActive.mockResolvedValue([playbook(), playbook({ id: 'b', title: 'Second source' })]);
    const { client } = renderPanel();
    fireEvent.click(await screen.findByRole('combobox', { name: 'Guidance source' }));
    fireEvent.click(screen.getByRole('option', { name: 'Second source' }));
    client.setQueryData(queryKeys.grants.playbooks('org1'), [playbook()]);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Grant writing guidance' })).toBeVisible(),
    );
    expect(screen.queryByRole('heading', { name: 'Second source' })).toBeNull();
  });

  it('renders standing reminders and does not invent a corporate playbook', async () => {
    mockListActive.mockResolvedValue([playbook()]);
    renderPanel();
    const standing = screen.getByRole('region', { name: 'Standing rules' });
    expect(within(standing).getByText('Who signs what')).toBeVisible();
    expect(within(standing).getByText('Minimum fit before we apply')).toBeVisible();
    expect(within(standing).getByText('Voice')).toBeVisible();
    expect(within(standing).getByText('Budget rules')).toBeVisible();
    expect(within(standing).getByText('After an award')).toBeVisible();
    expect(within(standing).getByText(/No sign-off rule is saved/)).toBeVisible();

    const funderPlaybooks = screen.getByRole('region', { name: 'Funder playbooks' });
    expect(within(funderPlaybooks).getByText('Federal')).toBeVisible();
    expect(within(funderPlaybooks).getByText('Community foundations')).toBeVisible();
    expect(within(funderPlaybooks).queryByRole('button', { name: 'Read it' })).toBeNull();
    expect(within(funderPlaybooks).queryByText(/2 corporate awards/)).toBeNull();
    expect(within(funderPlaybooks).queryByText(/Phil drafted/)).toBeNull();
  });
});
