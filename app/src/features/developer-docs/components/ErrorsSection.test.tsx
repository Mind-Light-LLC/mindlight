import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PROBLEM_TYPES } from '../docsContent';
import { ErrorsSection } from './ErrorsSection';

describe('ErrorsSection', () => {
  it('renders the RFC 9457 overview and every documented problem type anchor', () => {
    render(<ErrorsSection />);
    expect(screen.getByRole('heading', { name: 'Errors' })).toBeInTheDocument();
    expect(screen.getByText('application/problem+json')).toBeInTheDocument();
    for (const problem of PROBLEM_TYPES) {
      expect(screen.getByRole('link', { name: problem.type })).toHaveAttribute(
        'href',
        `#${problem.type}`,
      );
    }
  });
});
