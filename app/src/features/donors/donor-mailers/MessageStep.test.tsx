// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MessageStep } from './MessageStep';

describe('MessageStep', () => {
  it('renders subject and message inputs, merge-field buttons, and live preview', () => {
    const onSubjectChange = vi.fn();
    const onBodyChange = vi.fn();
    render(
      <MessageStep
        subject="Hello {{first_name}}"
        body="Body text"
        onSubjectChange={onSubjectChange}
        onBodyChange={onBodyChange}
        sampleDonor={{
          id: 'd1',
          name: 'Ada Lovelace',
          email: 'ada@example.org',
          totalDonated: 250,
          giftCount: 2,
          lastGiftAt: '2026-01-15',
          segment: 'active',
        }}
      />,
    );

    expect(screen.getByText(/Hello Ada/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'First name' }));
    expect(onBodyChange).toHaveBeenCalledWith('Body text{{first_name}}');
  });
});
