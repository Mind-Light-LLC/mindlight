import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-three/fiber', () => ({
  Canvas: ({ camera }: { camera?: { fov?: number } }) => (
    <div data-testid="payment-canvas" data-fov={camera?.fov} />
  ),
  useFrame: vi.fn(),
}));

import PaymentScene from './PaymentScene';

describe('PaymentScene', () => {
  it('renders the 3D payment routing canvas with 45-degree camera fov', () => {
    render(<PaymentScene mouse={{ x: 0.25, y: -0.1 }} />);

    const canvas = screen.getByTestId('payment-canvas');
    expect(canvas).toBeTruthy();
    expect(canvas.getAttribute('data-fov')).toBe('45');
  });
});
