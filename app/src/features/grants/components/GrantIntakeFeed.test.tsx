/**
 * GrantIntakeFeed render tests.
 * The feed is purely presentational with an inline IntakeStepRow subcomponent.
 */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import GrantIntakeFeed from './GrantIntakeFeed';

// No mocks needed -- GrantIntakeFeed has no external dependencies.

const ALL_STEP_LABELS = [
  'Extracting text from PDF',
  'Parsing NOFO structure',
  'Writing section outline',
  'Done',
];

describe('GrantIntakeFeed', () => {
  it('renders all 4 step labels regardless of status', () => {
    render(<GrantIntakeFeed status="idle" />);
    for (const label of ALL_STEP_LABELS) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it('idle: default plan message is shown above step list', () => {
    render(<GrantIntakeFeed status="idle" />);
    expect(screen.getByText(/Extracting funder questions and timeline/i)).toBeInTheDocument();
  });

  it('custom planMessage prop renders above step list', () => {
    render(<GrantIntakeFeed status="idle" planMessage="Custom message here" />);
    expect(screen.getByText('Custom message here')).toBeInTheDocument();
  });

  it('uploading: renders without crash and shows step list', () => {
    render(<GrantIntakeFeed status="uploading" />);
    expect(screen.getByText('Extracting text from PDF')).toBeInTheDocument();
  });

  it('parsing: renders without crash', () => {
    render(<GrantIntakeFeed status="parsing" />);
    expect(screen.getByText('Parsing NOFO structure')).toBeInTheDocument();
  });

  it('writing: renders without crash', () => {
    render(<GrantIntakeFeed status="writing" />);
    expect(screen.getByText('Writing section outline')).toBeInTheDocument();
  });

  it('done: renders without crash', () => {
    render(<GrantIntakeFeed status="done" />);
    expect(screen.getByText('Done')).toBeInTheDocument();
  });

  it('error: step list is visible, no crash', () => {
    render(<GrantIntakeFeed status="error" />);
    for (const label of ALL_STEP_LABELS) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });
});
