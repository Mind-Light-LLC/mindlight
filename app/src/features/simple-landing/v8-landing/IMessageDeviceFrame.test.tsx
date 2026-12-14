import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IMessageDeviceFrame } from './IMessageDeviceFrame';

describe('IMessageDeviceFrame', () => {
  it('renders glowing phone input and Continue CTA without STEP 1 or channel labels', () => {
    const onChangeInput = vi.fn();
    const onSend = vi.fn();
    const inputRef = createRef<HTMLInputElement>();

    const { container, rerender } = render(
      <IMessageDeviceFrame
        channel="imessage"
        senderBadge="David Park · Board Treasurer"
        showPhoto
        bubbles={[
          { id: '1', from: 'user', text: 'Dropped 14 crates!', tapback: '👍', read: true },
          { id: '2', from: 'phil', text: 'Logged to Pantry Intake.', read: true },
          { id: '3', from: 'user', text: 'Heading back now.', read: false },
        ]}
        isTyping
        inputValue="4155550199"
        awaitingPhonePrompt={null}
        onChangeInput={onChangeInput}
        onSend={onSend}
        inputRef={inputRef}
      />,
    );

    expect(container.querySelector('[data-phone-channel="imessage"]')).not.toBeNull();
    expect(screen.getByText('9:42')).toBeInTheDocument();
    expect(screen.getByText('5G')).toBeInTheDocument();
    expect(screen.getByText('David Park · Board Treasurer')).toBeInTheDocument();
    expect(screen.getByAltText(/Volunteer photo of fresh produce crates/i)).toBeInTheDocument();
    expect(screen.getByText('👍')).toBeInTheDocument();
    expect(screen.getByText('Read')).toBeInTheDocument();
    expect(screen.getByText('Delivered')).toBeInTheDocument();
    expect(screen.getByLabelText('Phil is typing')).toBeInTheDocument();

    expect(screen.queryByText(/Step 1 · Your phone/i)).toBeNull();
    expect(screen.queryByText(/Text Message · SMS/i)).toBeNull();
    expect(screen.queryByText('iMessage')).toBeNull();

    const input = screen.getByLabelText(/Enter your phone number/i);
    expect(input).toHaveAttribute('type', 'tel');
    expect(input).toHaveAttribute('inputmode', 'tel');
    expect(input).toHaveAttribute('autocomplete', 'tel');
    expect(input).toHaveStyle({ fontSize: '1rem' });

    fireEvent.focus(input);
    fireEvent.blur(input);

    fireEvent.change(input, { target: { value: '5105550142' } });
    expect(onChangeInput).toHaveBeenCalledWith('5105550142');

    const continueBtn = screen.getByRole('button', { name: /Continue/i });
    fireEvent.click(continueBtn);
    expect(onSend).toHaveBeenCalledWith('4155550199');

    rerender(
      <IMessageDeviceFrame
        channel="sms"
        senderBadge="Maya Lin · Volunteer"
        showPhoto={false}
        bubbles={[
          { id: '1', from: 'user', text: 'Morning delivery arrived.', tapback: '👍', read: true },
        ]}
        isTyping={false}
        inputValue=""
        awaitingPhonePrompt={null}
        onChangeInput={onChangeInput}
        onSend={onSend}
        inputRef={inputRef}
      />,
    );

    expect(container.querySelector('[data-phone-channel="sms"]')).not.toBeNull();
    expect(container.querySelector('[data-bubble-channel="sms"]')).not.toBeNull();
    expect(screen.queryByText(/Sent as SMS/i)).toBeNull();
    expect(screen.getByPlaceholderText('Enter your phone number...')).toBeInTheDocument();
    expect(container.textContent ?? '').not.toContain('\u2014');
  });

  it('surfaces awaitingPhonePrompt helper copy and announces inline phoneError with aria-invalid', () => {
    const onSend = vi.fn();
    render(
      <IMessageDeviceFrame
        senderBadge="David Park · Board Treasurer"
        showPhoto={false}
        bubbles={[]}
        isTyping={false}
        inputValue="415-555"
        awaitingPhonePrompt="What is our unrestricted cash?"
        phoneError="Enter all 10 digits of your mobile number, like (415) 555-0199, to move forward."
        onChangeInput={vi.fn()}
        onSend={onSend}
        inputRef={createRef<HTMLInputElement>()}
      />,
    );

    const input = screen.getByPlaceholderText('Enter your 10-digit phone number...');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/Enter all 10 digits/i);

    fireEvent.submit(input.closest('form')!);
    expect(onSend).toHaveBeenCalledWith('415-555');
  });
});
