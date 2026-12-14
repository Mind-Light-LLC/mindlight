import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import TrustStripSection from './TrustStripSection';

const renderSection = () =>
  render(
    <MemoryRouter>
      <TrustStripSection />
    </MemoryRouter>,
  );

describe('TrustStripSection', () => {
  it('renders the four pillar headings', () => {
    renderSection();
    expect(screen.getByRole('heading', { name: 'Verification is free.' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '0% platform fee on donations.' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Money never moves trust.' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Security, in the open.' })).toBeTruthy();
  });

  it('links each pillar to an existing route', () => {
    renderSection();
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(hrefs).toEqual(['/onboarding', '/pricing', '/why-trust-us', '/trust']);
  });

  it('keeps the fee claim donation-scoped and never renders MLII', () => {
    const { container } = renderSection();
    const text = container.textContent ?? '';
    expect(text).toContain('0% platform fee on donations.');
    expect(text).toContain('We never take a cut.');
    expect(text).not.toContain('MLII');
  });
});
