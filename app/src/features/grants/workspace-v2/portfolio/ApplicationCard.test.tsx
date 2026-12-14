import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ApplicationCard from './ApplicationCard';
import { URGENT } from '../grantWorkspaceTokens';
import type { ApplicationRow, RosterRow } from '../hooks/usePortfolioData';

const NOW = new Date('2026-06-22T12:00:00Z');

function app(overrides: Partial<ApplicationRow> = {}): ApplicationRow {
  return {
    id: 'app1',
    nonprofit_id: 'org',
    grant_opportunity_id: null,
    status: 'in_progress',
    match_score: null,
    match_reasons: null,
    draft_content: null,
    final_content: null,
    submitted_date: null,
    decision_date: null,
    amount_requested: 50000,
    amount_awarded: null,
    notes: 'Ford Foundation',
    reminder_date: '2026-06-25',
    created_at: null,
    updated_at: null,
    assignee_id: 'm1',
    answers: null,
    question_answers: { q1: { content: 'done' }, q2: { content: '' } },
    document_checklist: null,
    writing_progress: null,
    program_id: null,
    fund_id: null,
    campaign_id: null,
    cited_evidence: {},
    approved_at: null,
    approved_by_user: null,
    phil_drafted_at: null,
    ...overrides,
  } as ApplicationRow;
}

// Keyed by nonprofit_team.id, which is what assignee_id is a foreign key to.
function rosterRow(): RosterRow {
  return {
    id: 'm1',
    profile_id: 'p1',
    full_name: 'Ada Lovelace',
    profiles: { display_name: 'Ada Lovelace', avatar_url: null },
  } as RosterRow;
}

function rosterMap(): Map<string, RosterRow> {
  return new Map<string, RosterRow>([['m1', rosterRow()]]);
}

describe('ApplicationCard', () => {
  it('renders the status chip, funder, amount, countdown, progress, and assignee', () => {
    render(
      <ApplicationCard
        application={app()}
        rosterByTeamId={rosterMap()}
        roster={[rosterRow()]}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );
    expect(screen.getByText('Drafting')).toBeInTheDocument();
    expect(screen.getByText('Ford Foundation')).toBeInTheDocument();
    expect(screen.getByText('3 days left')).toBeInTheDocument();
    expect(screen.getByText(/1 of 2 answered/)).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
  });

  it('shows the trail dots at the Write stage and one next-move button', () => {
    render(
      <ApplicationCard
        application={app()}
        rosterByTeamId={rosterMap()}
        roster={[rosterRow()]}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );
    expect(screen.getByRole('img', { name: /trail stage: write/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /answer 1 question/i })).toBeInTheDocument();
  });

  it('derives the next move from stage: nudges the assignee once Phil has drafted', () => {
    render(
      <ApplicationCard
        application={app({ phil_drafted_at: '2026-06-20T00:00:00Z' })}
        rosterByTeamId={rosterMap()}
        roster={[rosterRow()]}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );
    expect(screen.getByRole('img', { name: /trail stage: green light/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /nudge ada lovelace/i })).toBeInTheDocument();
  });

  it('opens the application when the next-move button is clicked', () => {
    const onOpen = vi.fn();
    render(
      <ApplicationCard
        application={app()}
        rosterByTeamId={rosterMap()}
        roster={[rosterRow()]}
        onOpen={onOpen}
        now={NOW}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /answer 1 question/i }));
    expect(onOpen).toHaveBeenCalledWith('app1');
  });

  it('shows an honest fallback when there is no assignee or funder', () => {
    render(
      <ApplicationCard
        application={app({ assignee_id: null, notes: null })}
        rosterByTeamId={new Map()}
        roster={[]}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );
    expect(screen.getByText('Funder not specified')).toBeInTheDocument();
    expect(screen.getByText('Unassigned')).toBeInTheDocument();
  });

  it('drills in on click', () => {
    const onOpen = vi.fn();
    render(
      <ApplicationCard
        application={app()}
        rosterByTeamId={rosterMap()}
        roster={[rosterRow()]}
        onOpen={onOpen}
        now={NOW}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Open Ford Foundation application/i }));
    expect(onOpen).toHaveBeenCalledWith('app1');
  });

  // The All Peoples rows: saved in March, nobody started, and the card told the
  // director they were four months late on their own work.
  it('states a closed funder window quietly instead of alarming on it', () => {
    render(
      <ApplicationCard
        application={
          {
            ...app({ status: 'saved', reminder_date: null }),
            grant_opportunity: {
              funder_name: 'Ford Foundation',
              title: null,
              deadline: '2026-03-23',
            },
          } as never
        }
        rosterByTeamId={rosterMap()}
        roster={[rosterRow()]}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );
    const closed = screen.getByText('Closed 91 days ago');
    expect(closed).toBeInTheDocument();
    expect(closed).not.toHaveStyle({ color: URGENT });
    expect(screen.queryByText(/overdue/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /look for the next cycle/i })).toBeInTheDocument();
  });

  it('keeps the urgent countdown for started work that is genuinely late', () => {
    render(
      <ApplicationCard
        application={app({ status: 'in_progress', reminder_date: '2026-06-19' })}
        rosterByTeamId={rosterMap()}
        roster={[rosterRow()]}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );
    const late = screen.getByText('3 days overdue');
    expect(late).toBeInTheDocument();
    expect(late).toHaveStyle({ color: URGENT });
  });

  it('drills in on keyboard activation', () => {
    const onOpen = vi.fn();
    render(
      <ApplicationCard
        application={app()}
        rosterByTeamId={rosterMap()}
        roster={[rosterRow()]}
        onOpen={onOpen}
        now={NOW}
      />,
    );
    const card = screen.getByRole('button', { name: /Open Ford Foundation application/i });
    fireEvent.keyDown(card, { key: 'Enter' });
    expect(onOpen).toHaveBeenCalledWith('app1');
  });

  it('shows the Asked by text chip when the creation ledger says so', () => {
    render(
      <ApplicationCard
        application={
          {
            ...app(),
            creation_context: { channel: 'imessage' },
          } as ApplicationRow
        }
        rosterByTeamId={rosterMap()}
        roster={[rosterRow()]}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );
    expect(screen.getByText('Asked by text')).toBeInTheDocument();
  });

  it('shows Assembled and what Phil has already done when Phil drafted the packet', () => {
    render(
      <ApplicationCard
        application={app({ phil_drafted_at: '2026-06-20T00:00:00Z' })}
        rosterByTeamId={rosterMap()}
        roster={[rosterRow()]}
        onOpen={vi.fn()}
        now={NOW}
      />,
    );
    expect(screen.getByText('Assembled')).toBeInTheDocument();
    expect(screen.getByText(/Phil assembled the packet/i)).toBeInTheDocument();
  });
});
