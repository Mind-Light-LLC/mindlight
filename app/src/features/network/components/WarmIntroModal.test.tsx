import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { WarmIntroModal, type WarmIntroDraft } from './WarmIntroModal';

const INITIAL_DRAFT: WarmIntroDraft = {
  recipientName: 'Pacific Coast Community Foundation',
  recipientEmail: 'grants@pacificcoast.org',
  subject: 'Introduction from Mind Light Test Nonprofit',
  body: 'Hello team, sharing our reusable Funder Data Room for your review.',
};

describe('WarmIntroModal', () => {
  it('never auto-sends and sends edited fields only after human confirmation click', () => {
    const onConfirmSend = vi.fn();
    const onClose = vi.fn();

    render(
      <WarmIntroModal
        isOpen
        draft={INITIAL_DRAFT}
        onConfirmSend={onConfirmSend}
        onClose={onClose}
      />,
    );

    expect(onConfirmSend).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Recipient email'), {
      target: { value: 'program.officer@pacificcoast.org' },
    });
    fireEvent.change(screen.getByLabelText('Subject'), {
      target: { value: 'Youth Literacy Partnership Inquiry' },
    });
    fireEvent.change(screen.getByLabelText('Message body'), {
      target: { value: 'Updated personal note with our Tier 2 data room.' },
    });

    expect(onConfirmSend).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Send Warm Intro' }));
    expect(onConfirmSend).toHaveBeenCalledTimes(1);
    expect(onConfirmSend).toHaveBeenCalledWith({
      recipientEmail: 'program.officer@pacificcoast.org',
      subject: 'Youth Literacy Partnership Inquiry',
      body: 'Updated personal note with our Tier 2 data room.',
    });
  });

  it('disables Send Warm Intro for invalid email or blank fields and handles Cancel', () => {
    const onConfirmSend = vi.fn();
    const onClose = vi.fn();

    render(
      <WarmIntroModal
        isOpen
        draft={INITIAL_DRAFT}
        errorMessage="Delivery failed. Try again."
        onConfirmSend={onConfirmSend}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('alert').textContent).toContain('Delivery failed. Try again.');

    const sendBtn = screen.getByRole('button', { name: 'Send Warm Intro' }) as HTMLButtonElement;
    expect(sendBtn.disabled).toBe(false);

    fireEvent.change(screen.getByLabelText('Recipient email'), {
      target: { value: 'not-an-email' },
    });
    expect(sendBtn.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirmSend).not.toHaveBeenCalled();
  });

  it('renders nothing when closed', () => {
    render(
      <WarmIntroModal
        isOpen={false}
        draft={INITIAL_DRAFT}
        onConfirmSend={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
