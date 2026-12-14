import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GrainOverlay } from './GrainOverlay';
import { GRAIN_NOISE_DATA_URI, TEXTURE_OPACITY } from './grainLayers';

/**
 * One definition of grain, worn by the record covers and by the design-partner
 * strip. These pin the parts that make it safe to lay over anything: it never
 * takes a click, it is never announced, and it never becomes content.
 */
describe('GrainOverlay', () => {
  it('is inert: no pointer events, hidden from the accessibility tree', () => {
    render(<GrainOverlay data-testid="g" />);
    const layer = screen.getByTestId('g');
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    expect(layer.style.pointerEvents).toBe('none');
  });

  it('fills its containing block rather than taking space', () => {
    render(<GrainOverlay data-testid="g" />);
    const layer = screen.getByTestId('g');
    expect(layer.style.position).toBe('absolute');
    // jsdom serialises `inset: 0` as '0', not '0px'.
    expect(layer.style.inset).toBe('0');
  });

  // NOT asserted through rendering: jsdom's CSS parser rejects a url() whose
  // data URI carries percent-encoded SVG and drops the declaration entirely, so
  // the value never reaches the style attribute in this environment even though
  // a browser paints it. The constant is the real thing to pin.
  it('carries fractal noise, tiled so it reads the same at any band height', () => {
    expect(GRAIN_NOISE_DATA_URI).toContain('feTurbulence');
    expect(GRAIN_NOISE_DATA_URI).toContain('stitchTiles');
  });

  it('grain and dither are actually different treatments', () => {
    const { rerender } = render(<GrainOverlay data-testid="g" />);
    // Only dither drives its dots from currentColor, so grain leaves it unset.
    expect(screen.getByTestId('g').style.color).toBe('');
    rerender(<GrainOverlay texture="dither" data-testid="g" />);
    expect(screen.getByTestId('g').style.color).not.toBe('');
  });

  it('tints dither dots dark on a light surface and light on a dark one', () => {
    const { rerender } = render(<GrainOverlay texture="dither" light data-testid="g" />);
    expect(screen.getByTestId('g').style.color).toBe('rgba(0, 0, 0, 0.56)');
    rerender(<GrainOverlay texture="dither" data-testid="g" />);
    expect(screen.getByTestId('g').style.color).toBe('rgba(255, 255, 255, 0.56)');
  });

  it('takes its strength from the shared scale unless overridden', () => {
    const { rerender } = render(<GrainOverlay data-testid="g" />);
    expect(screen.getByTestId('g').style.opacity).toBe(String(TEXTURE_OPACITY.grain));
    rerender(<GrainOverlay opacity={0.05} data-testid="g" />);
    expect(screen.getByTestId('g').style.opacity).toBe('0.05');
  });
});
