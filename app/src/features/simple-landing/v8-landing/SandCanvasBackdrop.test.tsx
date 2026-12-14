import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SandCanvasBackdrop } from './SandCanvasBackdrop';

describe('SandCanvasBackdrop', () => {
  it('renders the decorative sand backdrop layer', () => {
    render(<SandCanvasBackdrop reducedMotion />);
    const el = screen.getByTestId('sand-canvas-backdrop');
    expect(el).toBeInTheDocument();
    expect(el).toHaveAttribute('aria-hidden', 'true');
  });
});
