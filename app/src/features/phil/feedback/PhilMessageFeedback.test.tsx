import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('./philFeedbackApi', () => ({
  writePhilFeedback: vi.fn(async () => ({ ok: true, id: 'fb-1' })),
}));

const trainingConsent = vi.hoisted(() => ({ on: false }));
vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: () => trainingConsent.on,
}));

import { writePhilFeedback } from './philFeedbackApi';
import { PhilMessageFeedback } from './PhilMessageFeedback';

const writeMock = writePhilFeedback as unknown as ReturnType<typeof vi.fn>;

const baseProps = {
  nonprofitId: 'np-1',
  assistantRunId: 'run-1',
  conversationId: 'conv-1',
  messageId: 'msg-1',
};

describe('PhilMessageFeedback edit capture', () => {
  beforeEach(() => {
    writeMock.mockClear();
    writeMock.mockResolvedValue({ ok: true, id: 'fb-1' });
    trainingConsent.on = false;
  });

  it('does not say the suggestion trains Phil unless the organization has consented', () => {
    render(<PhilMessageFeedback {...baseProps} />);
    const toggle = screen.getByTestId('phil-feedback-edit-toggle');
    expect(toggle).toHaveAttribute('title', expect.stringMatching(/not used to train Phil/i));
    expect(toggle.getAttribute('title')).not.toMatch(/improve Phil/i);
  });

  it('says the suggestion can improve Phil only when training consent is on', async () => {
    trainingConsent.on = true;
    render(<PhilMessageFeedback {...baseProps} />);
    expect(screen.getByTestId('phil-feedback-edit-toggle')).toHaveAttribute(
      'title',
      expect.stringMatching(/improve Phil/i),
    );
    fireEvent.click(screen.getByTestId('phil-feedback-edit-toggle'));
    fireEvent.change(screen.getByTestId('phil-feedback-edit-textarea'), {
      target: { value: 'Here is the better answer.' },
    });
    fireEvent.click(screen.getByTestId('phil-feedback-edit-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('phil-feedback-edit-thanks')).toHaveTextContent(
        'Phil can learn from this',
      ),
    );
  });

  it('renders the "suggest a better answer" affordance', () => {
    render(<PhilMessageFeedback {...baseProps} />);
    expect(screen.getByTestId('phil-feedback-edit-toggle')).toBeInTheDocument();
  });

  it('opens a textarea and submits the rewrite as editAppliedText with rating 0', async () => {
    render(<PhilMessageFeedback {...baseProps} />);

    fireEvent.click(screen.getByTestId('phil-feedback-edit-toggle'));
    const textarea = screen.getByTestId('phil-feedback-edit-textarea');
    fireEvent.change(textarea, { target: { value: 'Here is the better answer.' } });
    fireEvent.click(screen.getByTestId('phil-feedback-edit-submit'));

    await waitFor(() => expect(writeMock).toHaveBeenCalledTimes(1));
    expect(writeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'np-1',
        assistantRunId: 'run-1',
        rating: 0,
        editAppliedText: 'Here is the better answer.',
      }),
    );
    // Honest, quiet confirmation; the current answer is unchanged.
    await waitFor(() =>
      expect(screen.getByTestId('phil-feedback-edit-thanks')).toHaveTextContent(
        'not used to train Phil',
      ),
    );
  });

  it('keeps submit disabled until the user types something', () => {
    render(<PhilMessageFeedback {...baseProps} />);
    fireEvent.click(screen.getByTestId('phil-feedback-edit-toggle'));
    const submit = screen.getByTestId('phil-feedback-edit-submit') as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
  });

  it('does not render when there is no submittable target', () => {
    const { container } = render(
      <PhilMessageFeedback
        nonprofitId={null}
        assistantRunId={null}
        conversationId={null}
        messageId={null}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});

/**
 * The rating row is revealed on hover of the turn (CSS, in
 * `philTurnAffordances.module.css`) rather than shouting under every answer
 * forever. `data-rated` is the one piece of that which is logic: once the row
 * carries a confirmation, fading it out on mouse-out would swallow the only
 * acknowledgement the click produces, so a rated row is pinned open.
 */
describe('PhilMessageFeedback reveal state', () => {
  beforeEach(() => {
    writeMock.mockClear();
    writeMock.mockResolvedValue({ ok: true, id: 'fb-1' });
    trainingConsent.on = false;
  });

  it('starts unrated, and carries the turn class it is given', () => {
    render(<PhilMessageFeedback {...baseProps} className="affordance-x" />);
    const row = screen.getByTestId('phil-message-feedback');
    expect(row).toHaveAttribute('data-rated', 'false');
    expect(row).toHaveClass('affordance-x');
  });

  it('pins itself open once a rating is recorded', async () => {
    render(<PhilMessageFeedback {...baseProps} />);
    fireEvent.click(screen.getByLabelText('Thumbs up'));
    await waitFor(() =>
      expect(screen.getByTestId('phil-message-feedback')).toHaveAttribute('data-rated', 'true'),
    );
  });

  it('pins itself open while the rewrite editor is up', () => {
    render(<PhilMessageFeedback {...baseProps} />);
    fireEvent.click(screen.getByTestId('phil-feedback-edit-toggle'));
    expect(screen.getByTestId('phil-message-feedback')).toHaveAttribute('data-rated', 'true');
  });
});
