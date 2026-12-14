import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WorkspacePhilAccentBar } from './WorkspacePhilAccentBar';

describe('WorkspacePhilAccentBar', () => {
  it('renders the label with custom accent color when visible', () => {
    render(<WorkspacePhilAccentBar label="Phil is tracking 3 grants" accentColor="#059669" />);
    const el = screen.getByTestId('workspace-phil-accent');
    expect(el.textContent).toContain('Phil is tracking 3 grants');
    expect(el.style.color).toBe('rgb(5, 150, 105)');
  });

  it('renders nothing when visible is false', () => {
    const { container } = render(<WorkspacePhilAccentBar label="Hidden accent" visible={false} />);
    expect(container.firstChild).toBeNull();
  });
});
