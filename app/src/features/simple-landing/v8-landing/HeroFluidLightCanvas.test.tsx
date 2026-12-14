import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HeroFluidLightCanvas } from './HeroFluidLightCanvas';

describe('HeroFluidLightCanvas', () => {
  it('renders the fluid light canvas cleanly under reduced motion', () => {
    const hostRef = React.createRef<HTMLDivElement>();
    render(
      <div ref={hostRef}>
        <HeroFluidLightCanvas accentRgb="212, 175, 55" reducedMotion hostRef={hostRef} />
      </div>,
    );
    expect(screen.getByTestId('hero-fluid-canvas')).toBeInTheDocument();
  });
});
