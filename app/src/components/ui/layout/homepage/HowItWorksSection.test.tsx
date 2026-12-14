import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import HowItWorksSection from './HowItWorksSection';

vi.mock('@contexts/DeviceContext', () => ({
  useDevice: () => ({ shouldReduceMotion: false }),
}));

describe('HowItWorksSection', () => {
  it('wires the APG tab roles with labelled panels and donor selected by default', () => {
    render(<HowItWorksSection />);
    expect(
      screen.getByRole('tablist', { name: 'How Mind Light works for each persona' }),
    ).toBeTruthy();

    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      'For donors',
      'For nonprofits',
      'For funders',
    ]);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].getAttribute('aria-selected')).toBe('false');

    const donorPanel = screen.getByRole('tabpanel');
    expect(donorPanel.getAttribute('aria-labelledby')).toBe('hp-hiw-tab-donor');
  });

  it('uses a roving tabindex', () => {
    render(<HowItWorksSection />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1, -1]);
  });

  it('moves selection and focus with ArrowRight / ArrowLeft', () => {
    render(<HowItWorksSection />);
    const tabs = screen.getAllByRole('tab');
    tabs[0].focus();

    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tabs[1]);

    fireEvent.keyDown(tabs[1], { key: 'ArrowLeft' });
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tabs[0]);
  });

  it('jumps to the first and last tab with Home / End and wraps at the edges', () => {
    render(<HowItWorksSection />);
    const tabs = screen.getAllByRole('tab');
    tabs[0].focus();

    fireEvent.keyDown(tabs[0], { key: 'End' });
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(tabs[2], { key: 'ArrowRight' });
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(tabs[0], { key: 'Home' });
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
  });

  it('keeps the donor copy donation-scoped', () => {
    render(<HowItWorksSection />);
    const donorPanel = screen.getByRole('tabpanel');
    expect(donorPanel.textContent).toContain('0% platform fee on donations');
    expect(donorPanel.textContent).toContain("the nonprofit's own Stripe account");
  });

  it('shows the In development chip on the funder panel', () => {
    render(<HowItWorksSection />);
    fireEvent.click(screen.getByRole('tab', { name: 'For funders' }));
    const funderPanel = screen.getByRole('tabpanel');
    expect(funderPanel.textContent).toContain('In development');
    expect(funderPanel.textContent).toContain('The funder workspace is in development.');
  });
});
