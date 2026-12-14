import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Mail } from 'lucide-react';
import { semantic, workspaceAccent } from '@styles/palette';
import { PhilActionCard } from './PhilActionCard';

describe('PhilActionCard', () => {
  it('stages an action with the hero eyebrow, Approve and Edit, and runs nothing until clicked', () => {
    const onApprove = vi.fn();
    const onEdit = vi.fn();
    render(
      <PhilActionCard
        state="staged"
        icon={Mail}
        title="Send 4 thank-you emails"
        detail="Drafted in your voice · nothing is sent yet"
        approveLabel="Approve and send"
        onApprove={onApprove}
        onEdit={onEdit}
      />,
    );
    expect(screen.getByTestId('phil-action-card-eyebrow')).toHaveTextContent(
      'Staged · needs your yes',
    );
    expect(screen.getByRole('region', { name: 'Send 4 thank-you emails' })).toBeInTheDocument();
    expect(onApprove).not.toHaveBeenCalled();
    const approve = screen.getByRole('button', { name: 'Approve and send' });
    expect(approve).toHaveAttribute('data-approval', 'required');
    fireEvent.click(approve);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('keeps unwired controls visible but disabled, and can drop Edit where there is none', () => {
    const { rerender } = render(<PhilActionCard state="staged" icon={Mail} title="Release" />);
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    rerender(<PhilActionCard state="staged" icon={Mail} title="Release" editable={false} />);
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    // Reject is always offered on a staged card, and needs no host to write nothing.
    expect(screen.getByRole('button', { name: 'Reject' })).toBeEnabled();
  });

  it('shows the receipt instead of controls once approved', () => {
    render(
      <PhilActionCard
        state="approved"
        icon={Mail}
        title="Thank 12 donors"
        receipt="12 notes queued · every one still editable"
      />,
    );
    expect(screen.getByTestId('phil-action-card-eyebrow')).toHaveTextContent('Approved');
    expect(screen.getByText('12 notes queued · every one still editable')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers only Edit for a ready draft', () => {
    render(<PhilActionCard state="ready" icon={Mail} title="Thank-you letter" onEdit={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled();
  });

  it('rejects without writing: the card dismisses itself and says nothing changed', () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    render(
      <PhilActionCard
        state="staged"
        icon={Mail}
        title="Send 2 letters"
        onApprove={onApprove}
        onReject={onReject}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(onReject).toHaveBeenCalledTimes(1);
    expect(onApprove).not.toHaveBeenCalled();
    expect(screen.getByTestId('phil-action-card-rejected')).toHaveTextContent(
      'Declined. Nothing changed.',
    );
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });
});

describe('PhilActionCard as the editable draft card', () => {
  const twoDonors = {
    messages: [
      { recipient: 'Ana Ruiz', text: 'Hi Ana, thank you for your first gift.' },
      { recipient: 'Sam Lee', text: 'Hi Sam, thank you for your first gift.' },
    ],
  };

  it('names the draft, keeps the lock line, and reads out its filled-in fields', () => {
    render(
      <PhilActionCard
        state="staged"
        eyebrow="Draft · Text message"
        lockLine="Nothing sends until you approve"
        title="Thank-you text to 2 first-time donors"
        fields={[
          { label: 'To', value: '2 first-time donors' },
          { label: 'Sends', value: 'Tomorrow, 10:00 AM' },
          { label: 'Signed', value: 'Maya Ortiz' },
        ]}
        approveLabel="Approve and schedule"
        onApprove={() => {}}
        editLabel="Edit draft"
        onEdit={() => {}}
        aside="Replies land in this thread"
      />,
    );
    expect(screen.getByTestId('phil-action-card-eyebrow')).toHaveTextContent(
      'Draft · Text message',
    );
    expect(screen.getByTestId('phil-action-card-lock')).toHaveTextContent(
      'Nothing sends until you approve',
    );
    const fields = within(screen.getByTestId('phil-action-card-fields'));
    expect(fields.getByText('To')).toBeInTheDocument();
    expect(fields.getByText('Tomorrow, 10:00 AM')).toBeInTheDocument();
    expect(fields.getByText('Maya Ortiz')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve and schedule' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Edit draft' })).toBeEnabled();
    expect(screen.getByText('Replies land in this thread')).toBeInTheDocument();
  });

  it('previews the message one recipient at a time with previous and next', () => {
    render(<PhilActionCard state="staged" title="Thank-you text" preview={twoDonors} />);
    const preview = within(screen.getByTestId('phil-action-card-preview'));
    expect(preview.getByText('Message')).toBeInTheDocument();
    expect(preview.getByText('Preview for Ana Ruiz, 1 of 2')).toBeInTheDocument();
    expect(preview.getByText('Hi Ana, thank you for your first gift.')).toBeInTheDocument();
    expect(preview.getByRole('button', { name: 'Previous recipient' })).toBeDisabled();

    fireEvent.click(preview.getByRole('button', { name: 'Next recipient' }));
    expect(preview.getByText('Preview for Sam Lee, 2 of 2')).toBeInTheDocument();
    expect(preview.getByText('Hi Sam, thank you for your first gift.')).toBeInTheDocument();
    expect(preview.getByRole('button', { name: 'Next recipient' })).toBeDisabled();

    fireEvent.click(preview.getByRole('button', { name: 'Previous recipient' }));
    expect(preview.getByText('Preview for Ana Ruiz, 1 of 2')).toBeInTheDocument();
  });

  it('shows one shared message with no pager', () => {
    render(
      <PhilActionCard
        state="ready"
        title="Thank-you letter"
        preview={{ label: 'Letter', messages: [{ recipient: null, text: 'Dear friends,' }] }}
      />,
    );
    const preview = within(screen.getByTestId('phil-action-card-preview'));
    expect(preview.getByText('Letter')).toBeInTheDocument();
    expect(preview.getByText('Dear friends,')).toBeInTheDocument();
    expect(preview.queryByRole('button')).toBeNull();
  });

  it('says nothing changes until approval on a staged card unless the host names its own line', () => {
    const { rerender } = render(<PhilActionCard state="staged" title="Release" />);
    expect(screen.getByTestId('phil-action-card-lock')).toHaveTextContent(
      'Nothing changes until you approve',
    );
    rerender(<PhilActionCard state="staged" title="Release" lockLine={null} />);
    expect(screen.queryByTestId('phil-action-card-lock')).toBeNull();
    rerender(<PhilActionCard state="ready" title="Letter" onEdit={() => {}} />);
    expect(screen.queryByTestId('phil-action-card-lock')).toBeNull();
    rerender(<PhilActionCard state="approved" title="Release" receipt="Done." />);
    expect(screen.queryByTestId('phil-action-card-lock')).toBeNull();
  });

  it('holds every control while the host runs the approval', () => {
    render(
      <PhilActionCard
        state="staged"
        title="Release"
        approveLabel="Working…"
        onApprove={() => {}}
        onEdit={() => {}}
        busy
      />,
    );
    expect(screen.getByRole('button', { name: 'Working…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeDisabled();
  });

  it('shows an approval that did not go through instead of the controls', () => {
    render(
      <PhilActionCard
        state="staged"
        title="Release"
        onApprove={() => {}}
        outcome="Nothing was written."
      />,
    );
    expect(screen.getByTestId('phil-action-card-receipt')).toHaveTextContent(
      'Nothing was written.',
    );
    expect(screen.getByRole('status')).toHaveTextContent('Nothing was written.');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('sets domain-specific --phil-block-accent variables when accent or room is provided', () => {
    const cases: Array<{ accent: string; expectedHex: string }> = [
      { accent: 'grants', expectedHex: workspaceAccent.grants },
      { accent: 'financials', expectedHex: workspaceAccent.financials },
      { accent: 'donors', expectedHex: workspaceAccent.donors },
      { accent: 'programs', expectedHex: semantic.info },
    ];

    for (const { accent, expectedHex } of cases) {
      const { unmount } = render(
        <PhilActionCard state="staged" title={`${accent} task`} accent={accent} />,
      );
      const card = screen.getByTestId('phil-action-card');
      expect(card).toHaveAttribute('data-accent', accent);
      expect(card.style.getPropertyValue('--phil-block-accent')).toBe(expectedHex);
      unmount();
    }
  });
});
