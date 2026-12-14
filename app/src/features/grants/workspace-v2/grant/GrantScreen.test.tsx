import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import GrantScreen from './GrantScreen';
import type { ApplicationRow } from '../hooks/usePortfolioData';
import type { GrantSection } from '../../hooks/useGrantSections';

const grantSectionsState = vi.hoisted(() => ({
  sections: [] as GrantSection[],
  loading: false,
  error: null as string | null,
}));

vi.mock('./timeline/TimelinePanel', () => ({
  default: () => <div data-testid="timeline-panel">Timeline</div>,
}));
vi.mock('./export/ExportPanel', () => ({
  default: ({
    questionAnswers,
    nofoParsedQuestions,
  }: {
    questionAnswers: unknown;
    nofoParsedQuestions: unknown;
  }) => (
    <div
      data-testid="export-panel"
      data-question-answers={JSON.stringify(questionAnswers)}
      data-nofo-questions={JSON.stringify(nofoParsedQuestions)}
    >
      Export
    </div>
  ),
}));
// Stubbed like every sibling panel: this file tests stage routing and the props
// each stage receives, not studio internals. The real component runs against
// React Query in AnswerStudio.test.tsx, and mounting it here would need a
// QueryClientProvider this suite deliberately does not build.
vi.mock('./answers', () => ({
  AnswerStudio: ({
    applicationId,
    questionAnswers,
    nofoParsedQuestions,
  }: {
    applicationId: string;
    questionAnswers: unknown;
    nofoParsedQuestions: unknown;
  }) => (
    <div
      data-testid="answer-studio"
      data-application-id={applicationId}
      data-question-answers={JSON.stringify(questionAnswers)}
      data-nofo-questions={JSON.stringify(nofoParsedQuestions)}
    >
      Questions
    </div>
  ),
}));
vi.mock('./eligibility/EligibilityPanel', () => ({
  default: ({ trail }: { trail: unknown }) => (
    <div data-testid="eligibility-panel" data-has-trail={trail !== null}>
      Eligibility
    </div>
  ),
}));
vi.mock('./requirements', () => ({
  RequirementsPanel: ({ applicationId }: { applicationId: string }) => (
    <div data-testid="requirements-panel" data-application-id={applicationId}>
      Requirements
    </div>
  ),
}));
vi.mock('./review', () => ({
  ReviewApprovalPanel: ({
    applicationId,
    questionAnswers,
  }: {
    applicationId: string;
    questionAnswers: unknown;
  }) => (
    <div
      data-testid="review-panel"
      data-application-id={applicationId}
      data-question-answers={JSON.stringify(questionAnswers)}
    >
      Review
    </div>
  ),
}));
vi.mock('./audit/AuditPanel', () => ({
  default: ({ applicationId }: { applicationId: string }) => (
    <div data-testid="audit-panel" data-application-id={applicationId}>
      Audit
    </div>
  ),
}));
vi.mock('../hooks/useGrantEligibilityDecisions', () => ({
  useGrantEligibilityDecisions: () => ({
    decisions: [],
    loading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
// The bare-grant read of the funder's questions rides React Query too.
vi.mock('../hooks/useFunderQuestions', () => ({
  useFunderQuestions: () => null,
}));

vi.mock('../../hooks/useGrantSections', () => ({
  useGrantSections: () => ({
    sections: grantSectionsState.sections,
    loading: grantSectionsState.loading,
    error: grantSectionsState.error,
    refetch: vi.fn(),
  }),
}));
vi.mock('../hooks/useGrantRequirements', () => ({
  useGrantRequirements: () => ({
    requirements: [],
    loading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

function app(overrides: Partial<ApplicationRow> = {}): ApplicationRow {
  return {
    id: 'app1',
    nonprofit_id: 'org',
    status: 'in_progress',
    notes: 'Ford Foundation',
    question_answers: {},
    writing_progress: null,
    cited_evidence: {},
    reminder_date: null,
    ...overrides,
  } as unknown as ApplicationRow;
}

describe('GrantScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    grantSectionsState.sections = [];
    grantSectionsState.loading = false;
    grantSectionsState.error = null;
  });

  it('renders the funder, status, stage switcher, and the default stage (Questions)', () => {
    render(<GrantScreen application={app()} applicationId="app1" onBack={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Ford Foundation' })).toBeInTheDocument();
    expect(screen.getByText('Drafting')).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: 'Grant stage' })).toBeInTheDocument();
    // Opening lands on the funder's questions, not on an empty writing column.
    expect(screen.getByTestId('answer-studio')).toBeInTheDocument();
    expect(screen.queryByTestId('draft-stage')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Questions' })).toHaveAttribute('aria-selected', 'true');
  });

  it('renders the six unified lifecycle stages in order', () => {
    render(<GrantScreen application={app()} applicationId="app1" onBack={vi.fn()} />);
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent);
    expect(tabs).toEqual([
      'Requirements',
      'Eligibility',
      'Questions',
      'Review and Approval',
      'Submit and Export',
      'Audit',
    ]);
  });

  it('feeds the Questions stage the resolved section content, not stale legacy answers', () => {
    grantSectionsState.sections = [
      {
        id: 'section-1',
        application_id: 'app1',
        nonprofit_id: 'org',
        order_index: 0,
        title: 'Statement of need',
        question_text: 'Describe the need',
        draft_content: '',
        page_limit: null,
        word_limit: 200,
        kind: 'narrative',
        status: 'drafting',
        source_context: null,
        approved_by: null,
        approved_at: null,
        created_at: '2026-07-16T00:00:00.000Z',
        updated_at: '2026-07-16T00:00:00.000Z',
      },
    ];
    render(
      <GrantScreen
        application={app({ question_answers: { legacy: { content: 'old' } } })}
        applicationId="app1"
        onBack={vi.fn()}
      />,
    );
    const studio = screen.getByTestId('answer-studio');
    expect(studio.getAttribute('data-nofo-questions')).toContain('Describe the need');
    expect(studio.getAttribute('data-question-answers')).not.toContain('legacy');
  });

  it('shows an honest not-found state when the application is missing', () => {
    render(<GrantScreen application={null} applicationId="gone" onBack={vi.fn()} />);
    expect(screen.getByText(/could not be found/i)).toBeInTheDocument();
  });

  it('mounts the requirements panel, the review panel, and the audit shell', () => {
    render(<GrantScreen application={app()} applicationId="app1" onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Requirements' }));
    const panel = screen.getByTestId('requirements-panel');
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveAttribute('data-application-id', 'app1');
    expect(screen.queryByTestId('requirements-shell')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Review and Approval' }));
    const review = screen.getByTestId('review-panel');
    expect(review).toBeInTheDocument();
    expect(review).toHaveAttribute('data-application-id', 'app1');
    expect(screen.queryByTestId('review-shell')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Audit' }));
    expect(screen.getByTestId('audit-shell')).toBeInTheDocument();
  });

  it('mounts the real AuditPanel on the Audit stage rather than the empty shell', () => {
    render(<GrantScreen application={app()} applicationId="app1" onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Audit' }));
    const audit = screen.getByTestId('audit-panel');
    expect(audit).toBeInTheDocument();
    expect(audit).toHaveAttribute('data-application-id', 'app1');
  });

  it('mounts the export panel on the Submit and Export stage', () => {
    render(<GrantScreen application={app()} applicationId="app1" onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Submit and Export' }));
    expect(screen.getByTestId('export-panel')).toBeInTheDocument();
  });

  it('threads saved section drafts into review and export instead of stale legacy answers', () => {
    grantSectionsState.sections = [
      {
        id: 'section-1',
        application_id: 'app1',
        nonprofit_id: 'org',
        order_index: 0,
        title: 'Program narrative',
        question_text: 'Describe the program.',
        draft_content: 'Current section draft',
        page_limit: null,
        word_limit: 200,
        kind: 'narrative',
        status: 'drafting',
        source_context: null,
        approved_by: null,
        approved_at: null,
        created_at: '2026-07-16T00:00:00.000Z',
        updated_at: '2026-07-16T00:00:00.000Z',
      },
    ];
    render(
      <GrantScreen
        application={app({ question_answers: { legacy: 'stale' } })}
        applicationId="app1"
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Review and Approval' }));
    expect(screen.getByTestId('review-panel')).toHaveAttribute(
      'data-question-answers',
      JSON.stringify({ 'section-1': { content: 'Current section draft', word_count: 3 } }),
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Submit and Export' }));
    expect(screen.getByTestId('export-panel')).toHaveAttribute(
      'data-question-answers',
      JSON.stringify({ 'section-1': { content: 'Current section draft', word_count: 3 } }),
    );
    expect(screen.getByTestId('export-panel')).toHaveAttribute(
      'data-nofo-questions',
      expect.stringContaining('Describe the program.'),
    );
  });

  it('blocks review and export when the canonical draft cannot load', () => {
    grantSectionsState.error = 'network down';
    render(
      <GrantScreen
        application={app({ question_answers: { legacy: 'stale' } })}
        applicationId="app1"
        onBack={vi.fn()}
        initialStage="review"
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/review and export are unavailable/i);
    expect(screen.queryByTestId('review-panel')).not.toBeInTheDocument();
  });

  it('selects the Eligibility stage and mounts the panel with the row trail', () => {
    render(
      <GrantScreen
        application={app({ eligibility_trail: { verdict: 'unknown', criteria: [] } })}
        applicationId="app1"
        onBack={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Eligibility' }));
    const panel = screen.getByTestId('eligibility-panel');
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveAttribute('data-has-trail', 'true');
  });

  it('renders the persistent readiness rail outside the tab panel', () => {
    render(<GrantScreen application={app()} applicationId="app1" onBack={vi.fn()} />);
    expect(screen.getByRole('region', { name: 'Timeline and readiness' })).toBeInTheDocument();
  });

  it('returns to the portfolio via the back control', () => {
    const onBack = vi.fn();
    render(<GrantScreen application={app()} applicationId="app1" onBack={onBack} />);
    fireEvent.click(screen.getByRole('button', { name: 'Back to portfolio' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
