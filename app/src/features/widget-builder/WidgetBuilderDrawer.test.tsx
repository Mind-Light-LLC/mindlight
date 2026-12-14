import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TaskBankError,
  workspaceCardLayoutApi,
  workspaceWorkflowPlacementApi,
  type WorkspaceWorkflowPlacement,
} from '@api';
import {
  CURATED_PROVENANCE,
  ProposalReview,
  isValidReviewDescriptor,
  type LiveProposalEnvelope,
  type ProposalReviewProps,
  type ReviewDescriptor,
  type StarterKitDescriptor,
  type StarterKitReviewItem,
} from './ProposalReview';
import { WidgetBuilderDrawer, type LiveWidgetBuilderDrawerProps } from './WidgetBuilderDrawer';

const TASK = {
  version: 1 as const,
  kind: 'task' as const,
  title: 'Flag grant reports due',
  tab: 'grants' as const,
  trigger: { event: 'grant.report_due' as const },
  reads: ['grant_reports.due_date'],
  actions: ['grant-list'],
  forbids: ['send_email' as const],
  defaultLevel: 'suggest' as const,
  units: 1,
  summary: 'Show reports the team needs to prepare.',
};

const TOOL = {
  version: 1 as const,
  kind: 'tool' as const,
  title: 'Program inventory',
  tab: 'programs' as const,
  part: 'inventory_catalog' as const,
  config: {},
};

const kitItem = (
  kind: 'tool' | 'task',
  title: string,
  tab: string,
  summary: string,
  workflowKey: string,
  level?: 'suggest' | 'approve',
): StarterKitReviewItem => ({ kind, title, tab, summary, workflowKey, level });

const STARTER_KIT: StarterKitDescriptor = {
  kind: 'kit',
  title: 'California Community Starter Kit',
  summary: 'Core tools and governed Phil tasks across your workspace.',
  items: [
    kitItem('task', 'Grant deadlines', 'Grants', 'Flags NOFO deadlines.', 'deadlines', 'approve'),
    kitItem('task', 'Thank donors', 'Donors', 'Drafts thank-you notes.', 'thanks', 'suggest'),
    kitItem('tool', 'Restricted funds', 'Finances', 'Shows restricted funds.', 'funds'),
    kitItem('tool', 'Pantry stock', 'Programs', 'Tracks pantry stock.', 'enrolled'),
  ],
};

const provenance = {
  ...CURATED_PROVENANCE,
  modelId: 'test-model',
  proposedAt: '2026-11-05T16:00:00.000Z',
  promptSha256: 'a'.repeat(64),
};

function draftPrompt(promptText: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'What should this widget do?' }), {
    target: { value: promptText },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Draft widget' }));
}

describe('WidgetBuilderDrawer', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('requires a separate confirmation after a reviewed and edited task proposal', async () => {
    const propose = vi
      .fn()
      .mockResolvedValue({ ok: true, proposal: { descriptor: TASK, provenance } });
    const save = vi.fn().mockResolvedValue({ ok: true });
    const pages = [{ id: 'reports', title: 'Reports' }];
    render(
      <WidgetBuilderDrawer
        open
        tab="grants"
        pages={pages}
        onPropose={propose}
        onSave={save}
        onClose={vi.fn()}
      />,
    );

    const ask = 'Show the next grant report my team must prepare.';
    draftPrompt(ask);
    await screen.findByRole('textbox', { name: 'Widget name' });
    expect(propose).toHaveBeenCalledWith({ tab: 'grants', kind: 'task', prompt: ask });
    expect(save).not.toHaveBeenCalled();
    for (const copy of ['Suggest', 'Uses allowance only when delivered'])
      expect(screen.getByText(copy)).toBeTruthy();
    expect(screen.getByText(/Nothing is installed until you confirm/)).toBeTruthy();
    expect(screen.getByText(/test-model/)).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Widget name' }), {
      target: { value: 'Review grant reports due' },
    });
    fireEvent.click(screen.getByRole('combobox', { name: 'Page' }));
    fireEvent.click(screen.getByRole('option', { name: 'Reports' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add widget' }));
    const edited = { ...TASK, title: 'Review grant reports due' };
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({
        descriptor: edited,
        provenance,
        pageId: 'reports',
        programId: null,
      }),
    );
  });

  it('shows Approve badge for approve-level tasks and Free badge with program binding for tools', async () => {
    const approveProps: ProposalReviewProps<ReviewDescriptor> = {
      descriptor: { ...TASK, title: 'Prepare board packet', defaultLevel: 'approve' },
    };
    expect(isValidReviewDescriptor(approveProps.descriptor)).toBe(true);
    const { unmount } = render(<ProposalReview {...approveProps} />);
    for (const copy of ['Approve', 'Uses allowance only when delivered'])
      expect(screen.getByText(copy)).toBeTruthy();
    unmount();

    const propose = vi
      .fn()
      .mockResolvedValue({ ok: true, proposal: { descriptor: TOOL, provenance } });
    const save = vi.fn().mockResolvedValue({ ok: true });
    const programs = [{ id: 'pantry', title: 'Community pantry' }];
    render(
      <WidgetBuilderDrawer
        open
        tab="programs"
        pages={[]}
        programs={programs}
        onPropose={propose}
        onSave={save}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tool' }));
    draftPrompt('Show current pantry inventory.');
    await screen.findByRole('combobox', { name: 'Program' });
    for (const copy of ['Free', 'Record tool, never uses Phil allowance'])
      expect(screen.getByText(copy)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add widget' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('combobox', { name: 'Program' }));
    fireEvent.click(screen.getByRole('option', { name: 'Community pantry' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add widget' }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({
        descriptor: TOOL,
        provenance,
        pageId: null,
        programId: 'pantry',
      }),
    );
  });

  it('keeps proposal and save failures visible without claiming a write', async () => {
    const failDraft = { ok: false as const, error: 'Proposal unavailable.' };
    const okDraft = { ok: true as const, proposal: { descriptor: TASK, provenance } };
    const propose = vi.fn().mockResolvedValueOnce(failDraft).mockResolvedValueOnce(okDraft);
    const save = vi
      .fn()
      .mockResolvedValue({ ok: false, error: 'Your role cannot add this widget.' });
    const close = vi.fn();
    render(
      <WidgetBuilderDrawer
        open
        tab="grants"
        pages={[]}
        onPropose={propose}
        onSave={save}
        onClose={close}
      />,
    );
    draftPrompt('Show the next grant report my team must prepare.');
    expect((await screen.findByRole('alert')).textContent).toContain('Proposal unavailable.');
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Draft widget' }));
    await screen.findByRole('textbox', { name: 'Widget name' });
    fireEvent.click(screen.getByRole('button', { name: 'Add widget' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Your role cannot add this widget.',
    );
    expect(close).not.toHaveBeenCalled();
  });

  it('reviews a multi-tab Starter Kit and persists via @api while surfacing { error } failures', async () => {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const empty = { arranged: false, placements: [], removed: [], removedCapped: false };
    const live = { arranged: true, placements: [], removed: [], removedCapped: false };
    const loadErr = {
      data: null,
      error: new TaskBankError('RLS refused layout read.', 'forbidden'),
    };
    const loadSpy = vi
      .spyOn(workspaceCardLayoutApi, 'load')
      .mockResolvedValueOnce(loadErr)
      .mockResolvedValueOnce({ data: empty, error: null })
      .mockResolvedValue({ data: live, error: null });
    const arrangeSpy = vi
      .spyOn(workspaceCardLayoutApi, 'arrange')
      .mockResolvedValue({ data: { ...live, written: true }, error: null });
    const row = {
      id: 'p1',
      nonprofitId: orgId,
      tab: 'donors',
      pageId: null,
      key: 'thanks',
    } as WorkspaceWorkflowPlacement;
    const keepSpy = vi
      .spyOn(workspaceWorkflowPlacementApi, 'keep')
      .mockResolvedValue({ data: row, error: null });

    const envelope: LiveProposalEnvelope = { descriptor: STARTER_KIT, provenance };
    const confirmKit = vi.fn().mockResolvedValue({ ok: true });
    const close = vi.fn();
    const props: LiveWidgetBuilderDrawerProps = {
      open: true,
      tab: 'grants',
      pages: [],
      nonprofitId: orgId,
      initialProposal: envelope,
      onConfirmKit: confirmKit,
      onClose: close,
    };
    render(<WidgetBuilderDrawer {...props} />);

    expect(screen.getAllByText('Free').length).toBe(2);
    expect(screen.getByText('Approve')).toBeTruthy();
    expect(screen.getByText('Suggest')).toBeTruthy();
    for (const t of ['Grants', 'Donors', 'Finances', 'Programs'])
      expect(screen.getAllByText(new RegExp(t)).length).toBeGreaterThan(0);
    expect(screen.getByText(/Nothing is installed until you confirm/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm starter kit' }));
    expect((await screen.findByRole('alert')).textContent).toContain('RLS refused layout read.');
    expect(confirmKit).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm starter kit' }));
    await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
    expect(loadSpy).toHaveBeenCalledTimes(5);
    expect(arrangeSpy).toHaveBeenCalledWith(orgId, 'grants', null, [{ key: 'deadlines' }]);
    expect(keepSpy).toHaveBeenCalledTimes(3);
    expect(confirmKit).toHaveBeenCalledWith({ kit: STARTER_KIT, provenance, pageId: null });
  });

  it('handles empty starter kit items, empty starter queue, and cancel cleanly', () => {
    const close = vi.fn();
    const emptyKit: StarterKitDescriptor = { kind: 'kit', title: 'Empty Kit', items: [] };
    const { rerender } = render(
      <WidgetBuilderDrawer
        open
        tab="grants"
        pages={[]}
        initialProposal={emptyKit}
        onClose={close}
      />,
    );
    expect(screen.getByText(/Starter kit has zero items queued/)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Confirm starter kit' }).hasAttribute('disabled'),
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(close).toHaveBeenCalledTimes(1);

    rerender(<WidgetBuilderDrawer open tab="grants" pages={[]} onClose={close} />);
    expect(screen.getByText('Starter queue is clear')).toBeTruthy();
  });
});
