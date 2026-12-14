import { render, screen } from '@testing-library/react';
import { Info, ShieldCheck } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { StoreCallout } from './StoreCallout';

describe('StoreCallout', () => {
  it('renders a span with role=note for both success and neutral tones', () => {
    const { rerender } = render(
      <StoreCallout tone="success" icon={ShieldCheck}>
        Structure only. Nothing from any nonprofit is included.
      </StoreCallout>,
    );
    const note = screen.getByRole('note');
    expect(note.tagName).toBe('SPAN');
    expect(note).toHaveAttribute('data-tone', 'success');
    expect(note).toHaveTextContent('Structure only. Nothing from any nonprofit is included.');
    expect(note.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');

    rerender(
      <p>
        <StoreCallout tone="neutral" icon={Info}>
          Sensitive clients note.
        </StoreCallout>
      </p>,
    );
    const neutral = screen.getByRole('note');
    expect(neutral.tagName).toBe('SPAN');
    expect(neutral).toHaveAttribute('data-tone', 'neutral');
  });
});
