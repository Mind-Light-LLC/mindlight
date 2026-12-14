import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Code, CodeBlock } from './CodeBlock';

describe('CodeBlock', () => {
  it('renders label, code, and copies text to clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(<CodeBlock label="Request" code="curl https://api.mindlight.studio/v1/me" />);
    expect(screen.getByText('Request')).toBeInTheDocument();
    expect(screen.getByText('curl https://api.mindlight.studio/v1/me')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Copy request' }));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('curl https://api.mindlight.studio/v1/me');
  });

  it('shows failure state when clipboard throws and renders inline Code', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });

    render(
      <>
        <CodeBlock code="echo hi" />
        <Code>mcp:read</Code>
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
    expect(await screen.findByText('Copy failed')).toBeInTheDocument();
    expect(screen.getByText('mcp:read').tagName).toBe('CODE');
  });
});
