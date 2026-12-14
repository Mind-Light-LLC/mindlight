import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import FormulaNotation from './FormulaNotation';

/**
 * Notation sits BESIDE the plain-English formula, never instead of it, and it
 * must never be able to take the provenance panel down. That panel is what a
 * director opens when a figure is being challenged in a board meeting, so a
 * crash there is worse than an ugly formula.
 */

describe('FormulaNotation', () => {
  it('renders the expression', () => {
    const { container } = render(
      <FormulaNotation latex={String.raw`\frac{a}{b}`} spoken="a over b" />,
    );
    expect(container.querySelector('.katex')).not.toBeNull();
  });

  it('carries a spoken label and hides the markup from screen readers', () => {
    const { container } = render(
      <FormulaNotation latex={String.raw`\frac{a}{b}`} spoken="a over b" />,
    );
    // KaTeX's DOM read aloud is noise, so the expression is aria-hidden and the
    // sentence beside it is what gets announced.
    expect(screen.getByText('a over b')).toBeTruthy();
    expect(container.querySelector('[aria-hidden]')).not.toBeNull();
  });

  it('degrades instead of throwing on a malformed expression', () => {
    // `throwOnError: false` is the contract. If this ever throws, the whole
    // ExplainThis dialog goes with it.
    expect(() =>
      render(<FormulaNotation latex={String.raw`\frac{`} spoken="broken" />),
    ).not.toThrow();
    expect(screen.getByText('broken')).toBeTruthy();
  });

  it('degrades on an empty expression', () => {
    expect(() => render(<FormulaNotation latex="" spoken="nothing" />)).not.toThrow();
  });
});
