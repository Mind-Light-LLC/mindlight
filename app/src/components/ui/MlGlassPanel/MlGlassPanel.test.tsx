import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

import { MlGlassPanel } from './MlGlassPanel';

describe('MlGlassPanel', () => {
  it('renders children with default test id', () => {
    render(<MlGlassPanel>Glass content</MlGlassPanel>);
    expect(screen.getByTestId('ml-glass-panel')).toBeDefined();
    expect(screen.getByText('Glass content')).toBeDefined();
  });

  it('supports custom test id', () => {
    render(<MlGlassPanel data-testid="custom-glass">X</MlGlassPanel>);
    expect(screen.getByTestId('custom-glass')).toBeDefined();
  });
});
