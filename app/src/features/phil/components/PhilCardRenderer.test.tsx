import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilCardRenderer } from './PhilCardRenderer';
import { PhilCardBlock } from './blocks/PhilCardBlock';
import {
  PHIL_LAUNCH_VAULT_LOGIN_EVENT,
  type PhilLaunchVaultLoginDetail,
} from '../runtime/stagedCommitAction';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../lam';

/**
 * A `navigate` step. Since the footer split it drives the "Open X" control, NOT
 * the Apply button: applying is a commitment and opening a window is not. Before
 * the split this same fixture backed every Apply assertion below, which is
 * precisely the conflation the split removed.
 */
const NAV_ACTION: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Open grants',
  actionKind: 'navigate',
  target: 'grants',
  args: {},
  risk: 'read_only',
};

/** A step that actually commits something. This is what Apply is for. */
const COMMIT_ACTION: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 1,
  intent: 'Create the grant application',
  actionKind: 'assistant_action',
  target: 'grant-create',
  args: {},
  risk: 'commits_on_approve',
};

describe('PhilCardRenderer', () => {
  it('renders a summary card (title + summary + kind badge)', () => {
    const card: PhilCard = {
      id: 's1',
      kind: 'summary',
      title: 'Program summary',
      summary: 'Three programs.',
    };
    render(<PhilCardRenderer card={card} />);
    expect(screen.getByText('Program summary')).toBeInTheDocument();
    expect(screen.getByText('Three programs.')).toBeInTheDocument();
    expect(screen.getByTestId('phil-card-kind')).toHaveTextContent('summary');
  });

  it('renders a grant opportunity as a decision card and starts the save flow', () => {
    const onSave = vi.fn();
    const card: PhilCard = {
      id: 'grant-1',
      kind: 'grant_opportunity',
      title: 'Example Foundation',
      data: {
        program: 'Community Grant',
        fit: 'Strong',
        deadline: 'October 1, 2026',
        amount: '$50,000',
        eligibility: '501(c)(3) nonprofits',
        whyMatch: 'Funds youth programs in California.',
        missing: 'Response time was not stated.',
        sourceUrl: 'https://example.org/grant',
      },
    };

    render(<PhilCardRenderer card={card} onSaveGrantOpportunity={onSave} />);
    expect(screen.getByText('Fit: Strong')).toBeInTheDocument();
    expect(screen.getByText('$50,000')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open source/i })).toHaveAttribute(
      'href',
      'https://example.org/grant',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save opportunity' }));
    expect(onSave).toHaveBeenCalledWith(card);
  });

  it('collapses ruled-out opportunities by default', () => {
    const card: PhilCard = {
      id: 'grant-exclusions',
      kind: 'grant_exclusions',
      title: 'Ruled out',
      data: { entries: ['Invitation only.', 'School districts only.'] },
    };
    render(<PhilCardRenderer card={card} />);
    const disclosure = screen.getByTestId('phil-grant-exclusions');
    expect(screen.getByText('2 opportunities ruled out')).toBeInTheDocument();
    expect(disclosure).not.toHaveAttribute('open');
  });

  it('renders a form card with its fields as inputs', () => {
    const card: PhilCard = {
      id: 'f1',
      kind: 'form',
      title: 'New program',
      fields: [
        { key: 'name', label: 'Program name', type: 'text' },
        { key: 'notes', label: 'Notes', type: 'textarea' },
        { key: 'cadence', label: 'Cadence', type: 'select', options: ['weekly', 'monthly'] },
      ],
    };
    render(<PhilCardRenderer card={card} />);
    expect(screen.getByTestId('phil-card-fields')).toBeInTheDocument();
    expect(screen.getByTestId('phil-field-name')).toBeInTheDocument();
    expect(screen.getByTestId('phil-field-notes').tagName.toLowerCase()).toBe('textarea');
    // 'select' fields render via the custom CustomSelect dropdown (a <button> trigger),
    // never a native <select>, so the app never falls back to the browser-default menu.
    expect(screen.getByTestId('phil-field-cadence').tagName.toLowerCase()).toBe('button');
    expect(screen.getByText('Program name')).toBeInTheDocument();
  });

  it('renders a draft card', () => {
    const card: PhilCard = {
      id: 'd1',
      kind: 'draft',
      title: 'Board packet draft',
      summary: 'Review the sections.',
    };
    render(<PhilCardRenderer card={card} />);
    expect(screen.getByText('Board packet draft')).toBeInTheDocument();
    expect(screen.getByTestId('phil-card')).toHaveAttribute('data-card-kind', 'draft');
  });

  it('renders a plan card (title + step summary, no apply)', () => {
    const card: PhilCard = {
      id: 'p1',
      kind: 'plan',
      title: 'This turn',
      summary: '1. list_open_grants: see the current pipeline',
    };
    render(<PhilCardRenderer card={card} />);
    expect(screen.getByText('This turn')).toBeInTheDocument();
    expect(screen.getByText('1. list_open_grants: see the current pipeline')).toBeInTheDocument();
    expect(screen.getByTestId('phil-card')).toHaveAttribute('data-card-kind', 'plan');
    expect(screen.queryByTestId('phil-card-apply')).not.toBeInTheDocument();
  });

  it('renders a cta card with a Continue button bound to the governed apply handler', () => {
    const onApply = vi.fn();
    const card: PhilCard = {
      id: 'cta1',
      kind: 'cta',
      title: 'Next step',
      actions: [COMMIT_ACTION],
    };
    render(<PhilCardRenderer card={card} onApplyActions={onApply} />);
    const btn = screen.getByTestId('phil-card-apply');
    expect(btn).toHaveTextContent('Continue');
    fireEvent.click(btn);
    expect(onApply).toHaveBeenCalledWith([COMMIT_ACTION], card);
  });

  it('renders an actions card and delegates to onApplyActions (governed, no fork)', () => {
    const onApply = vi.fn();
    const card: PhilCard = {
      id: 'a1',
      kind: 'summary',
      title: 'With actions',
      actions: [COMMIT_ACTION],
    };
    render(<PhilCardRenderer card={card} onApplyActions={onApply} />);
    const btn = screen.getByTestId('phil-card-apply');
    expect(btn).toHaveTextContent('Approve');
    fireEvent.click(btn);
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledWith([COMMIT_ACTION], card);
  });

  it('renders an Edit control for a draft form_patch, never Approve or Watch', () => {
    const onApply = vi.fn();
    const edit: TaskActionV1 = {
      taskActionVersion: 1,
      stepIndex: 0,
      intent: 'Edit the intake',
      actionKind: 'form_patch',
      target: 'domain_intake',
      args: {},
      risk: 'draft',
    };
    const card: PhilCard = {
      id: 'e1',
      kind: 'form',
      title: 'Intake',
      actions: [edit],
    };
    render(<PhilCardRenderer card={card} onApplyActions={onApply} />);
    expect(screen.queryByTestId('phil-card-apply')).not.toBeInTheDocument();
    expect(screen.queryByTestId('phil-card-watch')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('phil-card-edit'));
    expect(onApply).toHaveBeenCalledWith([edit], card);
  });

  it('disables the apply button when allowApply is false', () => {
    const onApply = vi.fn();
    const card: PhilCard = {
      id: 'a2',
      kind: 'summary',
      title: 'Read only',
      actions: [COMMIT_ACTION],
    };
    render(<PhilCardRenderer card={card} onApplyActions={onApply} allowApply={false} />);
    const btn = screen.getByTestId('phil-card-apply');
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('surfaces a navigate step as its own Open control, never as Apply', () => {
    const onNavigate = vi.fn();
    const card: PhilCard = {
      id: 'n1',
      kind: 'grant_match',
      title: 'Hewlett Foundation',
      actions: [NAV_ACTION],
    };
    render(<PhilCardRenderer card={card} onNavigate={onNavigate} />);

    // The card offers a door and nothing to commit, so there is no Apply button.
    expect(screen.queryByTestId('phil-card-apply')).not.toBeInTheDocument();

    const open = screen.getByTestId('phil-card-nav');
    expect(open).toHaveTextContent('Open grants');
    expect(open).toHaveAttribute('data-nav-target', 'grants');
    fireEvent.click(open);
    expect(onNavigate).toHaveBeenCalledWith(NAV_ACTION, card);
  });

  it('renders both halves when a card can open AND commit', () => {
    const onNavigate = vi.fn();
    const onApply = vi.fn();
    const card: PhilCard = {
      id: 'n2',
      kind: 'cta',
      title: 'Both',
      actions: [NAV_ACTION, COMMIT_ACTION],
    };
    render(<PhilCardRenderer card={card} onApplyActions={onApply} onNavigate={onNavigate} />);

    fireEvent.click(screen.getByTestId('phil-card-nav'));
    expect(onNavigate).toHaveBeenCalledWith(NAV_ACTION, card);

    // Apply receives ONLY the committing step. Handing it the navigation too
    // would re-run the door through the write path it was split out of.
    fireEvent.click(screen.getByTestId('phil-card-apply'));
    expect(onApply).toHaveBeenCalledWith([COMMIT_ACTION], card);
  });

  it('keeps the Open control live in a read-only shared thread', () => {
    // `allowApply: false` means "do not let this reader commit anything". Opening
    // a window in the reader's own workspace commits nothing, and the executor
    // still scopes the target to their own allowed tabs.
    const onNavigate = vi.fn();
    const card: PhilCard = {
      id: 'n3',
      kind: 'summary',
      title: 'Shared',
      actions: [NAV_ACTION, COMMIT_ACTION],
    };
    render(
      <PhilCardRenderer
        card={card}
        onApplyActions={vi.fn()}
        onNavigate={onNavigate}
        allowApply={false}
      />,
    );
    expect(screen.getByTestId('phil-card-apply')).toBeDisabled();
    expect(screen.getByTestId('phil-card-nav')).not.toBeDisabled();
  });

  it('disables the Open control when no host handler is wired', () => {
    const card: PhilCard = {
      id: 'n4',
      kind: 'summary',
      title: 'Unwired',
      actions: [NAV_ACTION],
    };
    render(<PhilCardRenderer card={card} />);
    expect(screen.getByTestId('phil-card-nav')).toBeDisabled();
  });

  it('renders no footer at all when every navigate target is unreachable', () => {
    const card: PhilCard = {
      id: 'n5',
      kind: 'summary',
      title: 'Nowhere',
      actions: [{ ...NAV_ACTION, target: 'totally-not-a-tab' }],
    };
    render(<PhilCardRenderer card={card} onNavigate={vi.fn()} />);
    expect(screen.queryByTestId('phil-card-nav')).not.toBeInTheDocument();
    expect(screen.queryByTestId('phil-card-apply')).not.toBeInTheDocument();
  });

  it('renders an unknown kind via the generic fallback (title + badge, no crash)', () => {
    const card: PhilCard = {
      id: 'u1',
      kind: 'experimental_widget',
      title: 'Surprise',
      summary: 'Future kind.',
    };
    render(<PhilCardRenderer card={card} />);
    expect(screen.getByText('Surprise')).toBeInTheDocument();
    expect(screen.getByText('Future kind.')).toBeInTheDocument();
    expect(screen.getByTestId('phil-card-kind')).toHaveTextContent('experimental_widget');
    // Unknown kind does not render the form-fields block even if fields are present.
    expect(screen.queryByTestId('phil-card-fields')).not.toBeInTheDocument();
  });

  it('renders citation chips when the card carries citations', () => {
    const card: PhilCard = {
      id: 'c1',
      kind: 'summary',
      title: 'Cited summary',
      citations: [{ kind: 'program', programId: 'prog-1', sourceClass: 'verified_internal' }],
    };
    render(<PhilCardRenderer card={card} />);
    expect(screen.getByTestId('phil-card-citations')).toBeInTheDocument();
  });

  it('mounts all 4 schema archetypes via PhilCardRenderer and PhilCardBlock while keeping legacy cards intact', async () => {
    const tableCard: PhilCard = {
      id: 'sc-tbl',
      kind: 'summary',
      title: 'Verification Queue',
      data: { archetype: 'data_table', room: 'verification', columns: ['Case'], rows: [['A-1']] },
    };
    const diffCard: PhilCard = {
      id: 'sc-diff',
      kind: 'draft',
      title: 'Narrative Revision',
      data: { archetype: 'document_diff', beforeText: 'Old', afterText: 'New' },
    };
    const { unmount } = render(
      <>
        <PhilCardRenderer card={tableCard} />
        <PhilCardBlock block={{ kind: 'card', card: diffCard }} />
        <PhilCardRenderer card={{ id: 'leg-1', kind: 'summary', title: 'Legacy Card' }} />
      </>,
    );
    expect(await screen.findByTestId('schema-card-data-table')).toBeInTheDocument();
    expect(await screen.findByTestId('schema-card-document-diff')).toBeInTheDocument();
    expect(screen.getByTestId('phil-card-kind')).toHaveTextContent('summary');
    unmount();
  });

  it('applies edited staged_proposal fields to governed TaskActionV1 args and shows submitted status', async () => {
    const onApply = vi.fn();
    const onNavigate = vi.fn();
    const card: PhilCard = {
      id: 'sc-prop',
      kind: 'form',
      title: 'Stage Assistance Payment',
      fields: [
        { key: 'payee', label: 'Payee', type: 'text', value: 'Initial LLC' },
        { key: 'amount', label: 'Amount', type: 'number', value: 1500 },
      ],
      actions: [
        NAV_ACTION,
        { ...COMMIT_ACTION, args: { payee: 'Initial LLC', amount: 1500, memo: 'Tier 1' } },
      ],
      data: { archetype: 'staged_proposal', room: 'financials' },
    };
    render(<PhilCardRenderer card={card} onApplyActions={onApply} onNavigate={onNavigate} />);
    const payeeInput = await screen.findByTestId('schema-card-field-payee');
    fireEvent.change(payeeInput, { target: { value: 'Harbor Mgmt' } });
    fireEvent.change(screen.getByTestId('schema-card-field-amount'), {
      target: { value: '2250' },
    });
    fireEvent.click(screen.getByTestId('phil-card-nav'));
    expect(onNavigate).toHaveBeenCalledWith(NAV_ACTION, card);
    fireEvent.click(screen.getByTestId('schema-card-confirm'));
    expect(onApply).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          target: 'grant-create',
          args: { payee: 'Harbor Mgmt', amount: 2250, memo: 'Tier 1' },
        }),
      ],
      card,
    );
    expect(screen.getByTestId('schema-card-status')).toHaveTextContent(
      'Proposal submitted for approval',
    );
  });

  it('routes connector_setup Connect through vault handoff, onNavigate fallback, and onApplyActions', async () => {
    const onNavigate = vi.fn();
    const connCard: PhilCard = {
      id: 'sc-conn',
      kind: 'cta',
      title: 'Connect Apricot',
      data: { archetype: 'connector_setup', connectorKey: 'apricot', connectorLabel: 'Apricot' },
    };
    const captured: PhilLaunchVaultLoginDetail[] = [];
    const listener = (e: Event) => {
      const d = (e as CustomEvent<PhilLaunchVaultLoginDetail>).detail;
      d.handled = true;
      captured.push(d);
    };
    window.addEventListener(PHIL_LAUNCH_VAULT_LOGIN_EVENT, listener);
    const { unmount } = render(<PhilCardRenderer card={connCard} onNavigate={onNavigate} />);
    fireEvent.click(await screen.findByTestId('schema-card-confirm'));
    await waitFor(() => expect(captured).toHaveLength(1));
    expect(onNavigate).not.toHaveBeenCalled();
    window.removeEventListener(PHIL_LAUNCH_VAULT_LOGIN_EVENT, listener);
    unmount();

    // Unhandled vault event falls back to governed settings:integrations navigation.
    const { unmount: unmountFallback } = render(
      <PhilCardRenderer card={connCard} onNavigate={onNavigate} />,
    );
    fireEvent.click(await screen.findByTestId('schema-card-confirm'));
    await waitFor(() =>
      expect(onNavigate).toHaveBeenCalledWith(
        expect.objectContaining({ actionKind: 'navigate', target: 'settings:integrations' }),
        connCard,
      ),
    );
    unmountFallback();
  });

  it('handles read-only allowApply=false, empty state, and rejected onApplyActions error state', async () => {
    const emptyStaged: PhilCard = {
      id: 'sc-empty',
      kind: 'form',
      title: 'Empty Staged Card',
      actions: [COMMIT_ACTION],
      data: { archetype: 'staged_proposal' },
    };
    const { rerender } = render(
      <PhilCardRenderer card={emptyStaged} onApplyActions={vi.fn()} allowApply={false} />,
    );
    expect(await screen.findByTestId('schema-card-empty')).toBeInTheDocument();
    expect(screen.getByTestId('schema-card-confirm')).toBeDisabled();

    const failingApply = vi.fn().mockRejectedValueOnce(new Error('Approver gate rejected'));
    rerender(
      <PhilCardRenderer
        card={{ ...emptyStaged, id: 'sc-err', summary: 'Needs review.' }}
        onApplyActions={failingApply}
        allowApply
      />,
    );
    fireEvent.click(await screen.findByTestId('schema-card-confirm'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Approver gate rejected');
  });
});
