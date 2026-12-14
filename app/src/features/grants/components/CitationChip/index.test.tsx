import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { CitationChip } from './index';

describe('CitationChip', () => {
  it('renders the source label', () => {
    render(<CitationChip label="Mission Statement" snippet="We exist to serve." />);
    expect(screen.getByTestId('citation-chip-label')).toHaveTextContent('Mission Statement');
  });

  it('renders the snippet as title tooltip', () => {
    render(<CitationChip label="Annual Report" snippet="Served 500 families in 2025." />);
    const chip = screen.getByTestId('citation-chip');
    expect(chip).toHaveAttribute('title', 'Served 500 families in 2025.');
  });

  it('renders without crashing when no sourceIcon is provided', () => {
    render(<CitationChip label="Programs" snippet="Three active programs." />);
    expect(screen.getByTestId('citation-chip')).toBeInTheDocument();
  });
});
