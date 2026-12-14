// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import SystemEventMessage from './SystemEventMessage';
import EntityChip from './EntityChip';
import type { TeamSystemEvent } from '../../../utils/teamSystemEvents';

describe('SystemEventMessage', () => {
  it('renders the event title and its entity chip without crashing', () => {
    const event: TeamSystemEvent = {
      kind: 'donation_received',
      title: 'New $5,000 gift from a repeat donor',
      entity: { kind: 'donation', id: 'd1', label: '$5,000 gift', status: 'New' },
    };
    render(<SystemEventMessage event={event} createdAt="2026-07-02T10:00:00Z" />);
    expect(screen.getByText('New $5,000 gift from a repeat donor')).toBeTruthy();
    expect(screen.getByText('$5,000 gift')).toBeTruthy();
    expect(screen.getByText('New')).toBeTruthy();
  });

  it('renders a grant deadline event', () => {
    const event: TeamSystemEvent = {
      kind: 'grant_deadline',
      title: 'Weingart report due in 7 days',
      entity: { kind: 'grant', label: 'Weingart Foundation', status: 'Due Fri' },
    };
    render(<SystemEventMessage event={event} />);
    expect(screen.getByText('Weingart report due in 7 days')).toBeTruthy();
    expect(screen.getByText('Weingart Foundation')).toBeTruthy();
  });
});

describe('EntityChip', () => {
  it('renders as a link when given an href', () => {
    render(<EntityChip chip={{ kind: 'grant', label: 'Ballmer', href: '/grants/1' }} />);
    const link = screen.getByText('Ballmer').closest('a');
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe('/grants/1');
  });
});
