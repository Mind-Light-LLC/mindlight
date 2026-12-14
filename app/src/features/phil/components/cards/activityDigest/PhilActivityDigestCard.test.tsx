import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilCard } from '@/types/philEnvelope';
import { PhilCardRenderer } from '../../PhilCardRenderer';
import fixture from './__fixtures__/activityDigestCard.fixture.json';
import { PhilActivityDigestCard } from './PhilActivityDigestCard';
import { activityDigestCardView, type ActivityDigestView } from './activityDigestCardModel';

const FIXTURE: PhilCard = fixture;

function viewOf(card: PhilCard): ActivityDigestView {
  const view = activityDigestCardView(card);
  if (!view) throw new Error('card must parse');
  return view;
}

function digest(data: Record<string, unknown>): PhilCard {
  return { id: 'd', kind: 'activity_digest', title: 'What changed', data };
}

describe('PhilActivityDigestCard', () => {
  it('shows the title, the window from the data, and one row per workspace', () => {
    render(<PhilActivityDigestCard card={FIXTURE} view={viewOf(FIXTURE)} />);
    expect(screen.getByRole('heading', { name: 'What changed' })).toBeInTheDocument();
    expect(screen.getByTestId('phil-digest-window')).toHaveTextContent('Since Monday');
    const rows = screen.getAllByTestId('phil-digest-row');
    expect(rows.map((r) => r.getAttribute('data-workspace'))).toEqual([
      'grants',
      'donors',
      'financials',
      'programs',
      'events',
    ]);
    const grants = rows[0] as HTMLElement;
    expect(grants).toHaveTextContent('Grants:');
    expect(grants).toHaveTextContent('Hartwell application is almost done');
    expect(within(grants).getByText('Fri, Dec 11').tagName).toBe('STRONG');
    expect(within(grants).getByTestId('phil-digest-by')).toHaveTextContent(
      'Maria Chen, this morning',
    );
    expect(within(grants).getByTestId('phil-digest-badge')).toHaveAttribute(
      'data-tone',
      'needs_you',
    );
    expect(within(rows[2] as HTMLElement).getByText('Finances:')).toBeInTheDocument();
    expect(screen.getByTestId('phil-digest-as-of')).toHaveTextContent(/^As of Dec \d+, /);
  });

  it('switches window in place with the pills', () => {
    render(<PhilActivityDigestCard card={FIXTURE} view={viewOf(FIXTURE)} />);
    const week = screen.getByTestId('phil-digest-pill-this_week');
    expect(week).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('phil-digest-pill-today'));
    expect(screen.getByTestId('phil-activity-digest-card')).toHaveAttribute('data-period', 'today');
    expect(screen.getByTestId('phil-digest-pill-today')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByTestId('phil-digest-row')).toHaveLength(1);
    expect(screen.getByTestId('phil-digest-window')).toHaveTextContent('Today');
    fireEvent.click(screen.getByTestId('phil-digest-pill-this_month'));
    expect(screen.getByTestId('phil-digest-window')).toHaveTextContent('Since Dec 1');
    expect(screen.getAllByTestId('phil-digest-row')).toHaveLength(2);
  });

  it('opens a row through the governed navigate handler and executes nothing itself', () => {
    const onNavigate = vi.fn();
    render(
      <PhilActivityDigestCard card={FIXTURE} view={viewOf(FIXTURE)} onNavigate={onNavigate} />,
    );
    const doors = screen.getAllByTestId('phil-digest-row-open');
    expect(doors).toHaveLength(3);
    fireEvent.click(doors[1] as HTMLElement);
    expect(onNavigate).toHaveBeenCalledTimes(1);
    const [action, card] = onNavigate.mock.calls[0] ?? [];
    expect(action).toMatchObject({ actionKind: 'navigate', target: 'donors:activity' });
    expect(card).toBe(FIXTURE);
  });

  it('renders headlines as plain text when the host offers no navigate handler', () => {
    render(<PhilActivityDigestCard card={FIXTURE} view={viewOf(FIXTURE)} />);
    expect(screen.queryByTestId('phil-digest-row-open')).toBeNull();
    expect(screen.getByText('3 new gifts, $2,150')).toBeInTheDocument();
  });

  it('keeps quiet workspaces collapsed until asked', () => {
    render(<PhilActivityDigestCard card={FIXTURE} view={viewOf(FIXTURE)} />);
    const toggle = within(screen.getByTestId('phil-digest-quiet')).getByRole('button', {
      name: '2 quiet workspaces',
    });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Quiet workspaces' })).toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const list = screen.getByRole('list', { name: 'Quiet workspaces' });
    expect(list).toHaveTextContent('Team');
    expect(list).toHaveTextContent('Giving Map');
  });

  it('shows a calm empty state for a window where nothing changed', () => {
    const card = digest({
      periods: { this_week: { label: 'Since Monday', rows: [], quiet: ['grants', 'donors'] } },
    });
    render(<PhilActivityDigestCard card={card} view={viewOf(card)} />);
    const empty = screen.getByTestId('phil-digest-empty');
    expect(empty).toHaveTextContent('Nothing changed');
    expect(empty).toHaveTextContent('Since Monday, every workspace was quiet.');
    expect(screen.queryByTestId('phil-digest-row')).toBeNull();
    expect(screen.queryByTestId('phil-digest-quiet')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Time window' })).toBeNull();
  });

  it('says nothing about a window the data does not name', () => {
    const card = digest({ periods: { today: { rows: [] } } });
    render(<PhilActivityDigestCard card={card} view={viewOf(card)} />);
    expect(screen.queryByTestId('phil-digest-window')).toBeNull();
    expect(screen.getByTestId('phil-digest-empty')).toHaveTextContent(
      'Every workspace was quiet in this window.',
    );
    expect(screen.queryByTestId('phil-digest-as-of')).toBeNull();
  });
});

describe('PhilCardRenderer with activity_digest', () => {
  it('renders the digest card for the shared fixture', () => {
    render(<PhilCardRenderer card={FIXTURE} />);
    expect(screen.getByTestId('phil-activity-digest-card')).toHaveAttribute(
      'data-card-kind',
      'activity_digest',
    );
    expect(screen.queryByTestId('phil-card-kind')).toBeNull();
  });

  it('passes the navigate handler through to the rows', () => {
    const onNavigate = vi.fn();
    render(<PhilCardRenderer card={FIXTURE} onNavigate={onNavigate} allowApply={false} />);
    fireEvent.click(screen.getAllByTestId('phil-digest-row-open')[0] as HTMLElement);
    expect(onNavigate).toHaveBeenCalledWith(
      expect.objectContaining({ target: 'grants:3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b' }),
      FIXTURE,
    );
  });

  it('falls back to the generic card when nothing in the digest is usable', () => {
    const card: PhilCard = {
      id: 'odd',
      kind: 'activity_digest',
      title: 'This week',
      summary: 'Phil could not read the digest.',
      data: { periods: { this_week: { rows: [{ name: 'no workspace or headline' }] } } },
    };
    render(<PhilCardRenderer card={card} />);
    expect(screen.queryByTestId('phil-activity-digest-card')).toBeNull();
    expect(screen.getByTestId('phil-card')).toHaveAttribute('data-card-kind', 'activity_digest');
    expect(screen.getByText('This week')).toBeInTheDocument();
    expect(screen.getByText('Phil could not read the digest.')).toBeInTheDocument();
  });
});
