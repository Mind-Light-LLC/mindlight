import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IMessagePhotoBubble } from './IMessagePhotoBubble';

describe('IMessagePhotoBubble', () => {
  it('renders an authentic photo attachment bubble with title and caption', () => {
    render(
      <IMessagePhotoBubble
        photo={{
          badge: 'PHOTO · RECEIPT',
          title: 'East Bay Produce #4812',
          detail: '$1,840 · Direct Pantry Meals',
          accentFrom: '#1e293b',
          accentTo: '#0f172a',
        }}
        caption="Just snapped the invoice from the loading bay."
      />,
    );
    expect(screen.getByTestId('imessage-photo-bubble')).toBeInTheDocument();
    expect(screen.getByText('East Bay Produce #4812')).toBeInTheDocument();
    expect(screen.getByText('Just snapped the invoice from the loading bay.')).toBeInTheDocument();
  });
});
