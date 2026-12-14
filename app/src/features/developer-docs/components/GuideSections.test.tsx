import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  AuthenticationSection,
  OverviewSection,
  QuickstartSection,
  RateLimitsSection,
} from './GuideSections';

describe('GuideSections', () => {
  it('renders overview, quickstart, authentication, and rate limits headings and key details', () => {
    render(
      <>
        <OverviewSection />
        <QuickstartSection />
        <AuthenticationSection />
        <RateLimitsSection />
      </>,
    );

    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Quickstart' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Authentication and keys' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Rate limits' })).toBeInTheDocument();
    expect(screen.getByText('mcp:read')).toBeInTheDocument();
    expect(screen.getByText('RateLimit-Remaining')).toBeInTheDocument();
  });
});
