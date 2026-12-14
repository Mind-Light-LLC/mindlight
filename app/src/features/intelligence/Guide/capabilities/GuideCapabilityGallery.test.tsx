import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import React from 'react';
import GuideCapabilityGallery from './GuideCapabilityGallery';
import type { GuideCapability } from './types';
import type { GuideStyles } from '../constants';

const styles: GuideStyles = {
  bg: '#000000',
  sidebarBg: '#111111',
  text: '#ffffff',
  subtext: '#999999',
  border: '#333333',
  accent: '#D4AF37',
  codeBg: '#111111',
  cardBg: '#161616',
  fontFamily: 'sans-serif',
};

const caps: GuideCapability[] = [
  {
    id: 'ask',
    workspace: 'home',
    title: 'Ask anything',
    status: 'available',
    icon: 'FaTerminal',
    summary: 'Grounded answers.',
    detail: 'Ask in plain language.',
    how: ['Open Phil', 'Ask a question'],
    window: 'Phil conversation panel',
    media: {
      clip: '/videos/guide/phil-ask-your-org.mp4',
      poster: '/videos/guide/phil-ask-your-org.jpg',
      alt: 'Phil answers a donor question.',
    },
  },
  {
    id: 'grant-draft',
    workspace: 'grants',
    title: 'Draft a proposal',
    status: 'available',
    icon: 'FaCode',
    summary: 'A first draft.',
    detail: 'Phil structures the narrative.',
    how: ['Pick a grant', 'Ask Phil to draft'],
    window: 'Grant draft',
  },
  {
    id: 'grant-review',
    workspace: 'grants',
    title: 'Review and strengthen',
    status: 'rolling-out',
    icon: 'FaCheckCircle',
    summary: 'A second read.',
    detail: 'Phil checks the draft.',
    how: ['Open a draft'],
    window: 'Grant review',
  },
  {
    id: 'nowhere',
    workspace: 'not-a-real-tab',
    title: 'Unmapped capability',
    status: 'available',
    icon: 'FaRocket',
    summary: 'Should still be reachable.',
    detail: 'Falls back rather than vanishing.',
    how: ['Ask Phil'],
    window: 'Somewhere',
  },
];

const open = (title: string) => fireEvent.click(screen.getByText(title));

describe('GuideCapabilityGallery', () => {
  it('groups use cases under the workspace item they live on', () => {
    render(<GuideCapabilityGallery capabilities={caps} styles={styles} />);
    expect(screen.getByRole('region', { name: 'Home' })).toBeInTheDocument();
    const grants = screen.getByRole('region', { name: 'Grants' });
    expect(within(grants).getByText('Draft a proposal')).toBeInTheDocument();
    expect(within(grants).getByText('Review and strengthen')).toBeInTheDocument();
    expect(within(grants).getByText('2 use cases')).toBeInTheDocument();
  });

  it('renders nothing for a workspace item with no use cases', () => {
    render(<GuideCapabilityGallery capabilities={caps} styles={styles} />);
    expect(screen.queryByRole('region', { name: 'Giving Map' })).not.toBeInTheDocument();
  });

  it('keeps an unmapped capability reachable under "Across the workspace"', () => {
    render(<GuideCapabilityGallery capabilities={caps} styles={styles} />);
    const everywhere = screen.getByRole('region', { name: 'Across the workspace' });
    expect(within(everywhere).getByText('Unmapped capability')).toBeInTheDocument();
  });

  it('filters to one workspace item and back', () => {
    render(<GuideCapabilityGallery capabilities={caps} styles={styles} />);
    fireEvent.click(screen.getByRole('button', { name: /Grants 2/ }));
    expect(screen.queryByRole('region', { name: 'Home' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Grants' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Everything 4/ }));
    expect(screen.getByRole('region', { name: 'Home' })).toBeInTheDocument();
  });

  it('opens a walkthrough with the screen it happens on and the steps', () => {
    render(<GuideCapabilityGallery capabilities={caps} styles={styles} />);
    open('Draft a proposal');
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Grants · Grant draft')).toBeInTheDocument();
    expect(within(dialog).getByText('How to use it')).toBeInTheDocument();
    expect(within(dialog).getByText('Pick a grant')).toBeInTheDocument();
  });

  it('names the screen instead of showing a blank frame when nothing is filmed', () => {
    render(<GuideCapabilityGallery capabilities={caps} styles={styles} />);
    open('Draft a proposal');
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Clip in production')).toBeInTheDocument();
    expect(within(dialog).getAllByText('Grant draft').length).toBeGreaterThan(0);
  });

  it('renders the clip and its poster when a capability has been filmed', () => {
    render(<GuideCapabilityGallery capabilities={caps} styles={styles} />);
    open('Ask anything');
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByAltText('Phil answers a donor question.')).toHaveAttribute(
      'src',
      '/videos/guide/phil-ask-your-org.jpg',
    );
    expect(within(dialog).getByLabelText('Phil answers a donor question.')).toHaveAttribute(
      'src',
      '/videos/guide/phil-ask-your-org.mp4',
    );
    expect(within(dialog).queryByText('Clip in production')).not.toBeInTheDocument();
  });

  it('steps through the neighbours of the active filter without closing', () => {
    render(<GuideCapabilityGallery capabilities={caps} styles={styles} />);
    fireEvent.click(screen.getByRole('button', { name: /Grants 2/ }));
    open('Draft a proposal');

    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Previous/ })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Review and strengthen');
    expect(screen.getByText('2 of 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled();
  });

  it('carries the honest status through to the walkthrough', () => {
    render(<GuideCapabilityGallery capabilities={caps} styles={styles} />);
    open('Review and strengthen');
    expect(within(screen.getByRole('dialog')).getByText('Rolling out')).toBeInTheDocument();
  });

  // `waitFor` because AnimatePresence keeps the dialog mounted through its exit
  // animation, and the scroll lock is released by the unmount cleanup.
  it('closes on Escape and restores the page scroll', async () => {
    render(<GuideCapabilityGallery capabilities={caps} styles={styles} />);
    open('Draft a proposal');
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(document.body.style.overflow).not.toBe('hidden');
  });
});
