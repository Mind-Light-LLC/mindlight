import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import GoogleLogo from './GoogleLogo';

describe('GoogleLogo', () => {
  it('draws the four brand colors and hides itself from assistive tech', () => {
    render(<GoogleLogo />);
    const logo = screen.getByTestId('google-logo');
    expect(logo).toHaveAttribute('aria-hidden', 'true');
    const fills = Array.from(logo.querySelectorAll('path')).map((p) => p.getAttribute('fill'));
    expect(fills).toEqual(['#EA4335', '#4285F4', '#FBBC05', '#34A853']);
  });

  it('defaults to 18px and honors a custom size', () => {
    const { rerender } = render(<GoogleLogo />);
    expect(screen.getByTestId('google-logo')).toHaveAttribute('width', '18');
    rerender(<GoogleLogo size={24} />);
    expect(screen.getByTestId('google-logo')).toHaveAttribute('height', '24');
  });
});
