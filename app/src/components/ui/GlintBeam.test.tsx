import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { GlintBeam, useGlintOnChange } from './GlintBeam';

function Host({ value }: { value: string }) {
  const glint = useGlintOnChange(value);
  return (
    <div style={{ position: 'relative', overflow: 'hidden' }}>
      {glint.active && <GlintBeam beamKey={glint.beamKey} onDone={glint.done} />}
      <span>{value}</span>
    </div>
  );
}

describe('useGlintOnChange + GlintBeam', () => {
  it('does not fire on mount: the initial value is not news', () => {
    render(<Host value="$4,210" />);
    expect(screen.queryByTestId('glint-beam')).toBeNull();
  });

  it('fires once when the watched value changes', () => {
    const { rerender } = render(<Host value="$4,210" />);
    rerender(<Host value="$4,260" />);
    expect(screen.getByTestId('glint-beam')).toBeTruthy();
  });

  it('stays quiet on a re-render with the same value', () => {
    const { rerender } = render(<Host value="$4,210" />);
    rerender(<Host value="$4,210" />);
    expect(screen.queryByTestId('glint-beam')).toBeNull();
  });
});
