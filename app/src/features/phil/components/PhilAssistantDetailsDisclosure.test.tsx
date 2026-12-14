import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PhilAssistantDetailsDisclosure } from './PhilAssistantDetailsDisclosure';
import type { PhilMessage } from '../types';

const internalMsg = {
  role: 'assistant',
  content: 'Hi there',
  reasoningSummary: 'Plan: read grants table, then answer.',
  toolTrace: [{ name: 'read_grants' }],
  philTurnMeta: { memoryCount: 3, correlationId: 'abcdef1234' },
} as unknown as PhilMessage;

describe('PhilAssistantDetailsDisclosure', () => {
  it('hides internal reasoning and traces from end users by default', () => {
    const { container } = render(
      <PhilAssistantDetailsDisclosure msg={internalMsg} operatorChrome={false} />,
    );
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId('phil-assistant-details-toggle')).toBeNull();
  });

  it('shows a closed toggle when the operator flag is on', () => {
    render(<PhilAssistantDetailsDisclosure msg={internalMsg} operatorChrome />);
    const toggle = screen.getByTestId('phil-assistant-details-toggle');
    expect(toggle.textContent).toContain('Show details');
    expect(screen.queryByTestId('phil-turn-context-strip')).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByTestId('phil-turn-context-strip').textContent).toContain('3');
  });

  it('renders nothing for a plain greeting even for operators', () => {
    const greeting = { role: 'assistant', content: 'Hello!' } as unknown as PhilMessage;
    const { container } = render(<PhilAssistantDetailsDisclosure msg={greeting} operatorChrome />);
    expect(container.firstChild).toBeNull();
  });
});
