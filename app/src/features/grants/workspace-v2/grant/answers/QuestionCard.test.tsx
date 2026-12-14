import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import QuestionCard from './QuestionCard';
import type { NofoQuestionView } from './answerModel';

/**
 * QuestionCard renders one question, persists edits via the onSave prop, inserts
 * facts via the insertSignal prop, surfaces the advisory checklist, and carries
 * the ONE Draft with Phil door (the same drafter the writing workspace uses).
 */

const philSession = vi.hoisted(() => ({
  draft: '',
  citations: [],
  marks: [],
  isDrafting: false,
  error: null,
  phase: 'rest' as 'rest' | 'ready',
  progress: null,
  sectionId: null as string | null,
  generateDraft: vi.fn().mockResolvedValue(undefined),
  retry: vi.fn(),
  isRevising: false,
  revise: vi.fn(),
  clearDraft: vi.fn(),
}));
vi.mock('../../../hooks/usePhilSectionDraft', () => ({
  usePhilSectionDraft: () => philSession,
}));

function question(overrides: Partial<NofoQuestionView> = {}): NofoQuestionView {
  return {
    id: 'need',
    text: 'Statement of need',
    section: 'Narrative',
    requirements: 'Cite local data',
    wordLimit: 500,
    critical: true,
    ...overrides,
  };
}

describe('QuestionCard', () => {
  it('renders the question and its requirement chips', () => {
    render(<QuestionCard question={question()} initialContent="" onSave={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Statement of need' })).toBeInTheDocument();
    expect(screen.getByText('Narrative')).toBeInTheDocument();
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(screen.getByText('500 word limit')).toBeInTheDocument();
    expect(screen.getByText('Cite local data')).toBeInTheDocument();
  });

  it('holds the reviewer suggestions back until there is an answer to read them against', () => {
    // An empty box under a list of things to add reads as homework, so the
    // suggestions appear once the writer has written something.
    const { rerender } = render(
      <QuestionCard question={question()} initialContent="" onSave={vi.fn()} />,
    );
    expect(
      screen.queryByRole('heading', { name: /before a reviewer reads this/i }),
    ).not.toBeInTheDocument();
    rerender(
      <QuestionCard
        question={question()}
        initialContent="We serve 200 families."
        onSave={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('heading', { name: /before a reviewer reads this/i }),
    ).toBeInTheDocument();
  });

  it('edits the answer and persists it (primary interaction)', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<QuestionCard question={question()} initialContent="" onSave={onSave} />);
    const textarea = screen.getByLabelText('Answer for Statement of need');
    fireEvent.change(textarea, { target: { value: 'We serve 200 families.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save answer' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('need', 'We serve 200 families.'));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
  });

  it('surfaces a save error honestly', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('RLS denied'));
    render(<QuestionCard question={question()} initialContent="x" onSave={onSave} />);
    const textarea = screen.getByLabelText('Answer for Statement of need');
    fireEvent.change(textarea, { target: { value: 'edited' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(await screen.findByText(/RLS denied/i)).toBeInTheDocument();
  });

  it('appends an inserted fact when the insert signal advances', () => {
    const { rerender } = render(
      <QuestionCard
        question={question()}
        initialContent="Start."
        onSave={vi.fn()}
        insertSignal={null}
      />,
    );
    rerender(
      <QuestionCard
        question={question()}
        initialContent="Start."
        onSave={vi.fn()}
        insertSignal={{ text: 'Inserted fact.', nonce: 1 }}
      />,
    );
    const textarea = screen.getByLabelText('Answer for Statement of need') as HTMLTextAreaElement;
    expect(textarea.value).toContain('Inserted fact.');
    expect(textarea.value).toContain('Start.');
  });

  it('drafts THIS question through the one Phil door, grounded in the real opportunity', () => {
    render(
      <QuestionCard
        applicationId="app-1"
        nonprofitId="np-1"
        opportunityId="opp-1"
        question={question()}
        initialContent=""
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByText(/writes only after you keep the draft/i)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('draft-with-phil-button'));
    expect(philSession.generateDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'np-1',
        opportunityId: 'opp-1',
        sectionId: 'need',
        questionText: 'Statement of need',
      }),
    );
  });

  it('disables the door and says why when the card has no org in context', () => {
    render(
      <QuestionCard
        applicationId="app-1"
        question={question()}
        initialContent=""
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByTestId('draft-with-phil-button')).toBeDisabled();
    expect(screen.getByText(/Open this grant from your workspace/i)).toBeInTheDocument();
  });

  it('Keep puts the draft in the editor and saves it through the same path as a typed answer', async () => {
    philSession.phase = 'ready';
    philSession.sectionId = 'need';
    philSession.draft = 'We serve 312 youth a year.';
    const onSave = vi.fn().mockResolvedValue(undefined);
    try {
      render(
        <QuestionCard
          applicationId="app-1"
          nonprofitId="np-1"
          question={question()}
          initialContent=""
          onSave={onSave}
        />,
      );
      fireEvent.click(screen.getByTestId('use-draft-button'));
      await waitFor(() =>
        expect(onSave).toHaveBeenCalledWith('need', 'We serve 312 youth a year.'),
      );
      expect(screen.getByLabelText('Answer for Statement of need')).toHaveValue(
        'We serve 312 youth a year.',
      );
      await waitFor(() => expect(philSession.clearDraft).toHaveBeenCalled());
    } finally {
      philSession.phase = 'rest';
      philSession.sectionId = null;
      philSession.draft = '';
    }
  });

  it('shows the cited indicator for an answered question with a citation', () => {
    render(
      <QuestionCard
        question={question()}
        initialContent="We serve 200 families."
        onSave={vi.fn()}
        citations={[{ kind: 'program', refId: 'p1', snippet: 'Our pantry program' }]}
      />,
    );
    expect(screen.getByLabelText('This answer is cited')).toBeInTheDocument();
  });

  it('shows the needs-a-source indicator for an answered question with no citation', () => {
    render(
      <QuestionCard question={question()} initialContent="We serve families." onSave={vi.fn()} />,
    );
    expect(screen.getByLabelText('This answer needs a source')).toBeInTheDocument();
  });

  it('shows no source indicator for an unanswered question (no fabricated chip)', () => {
    render(<QuestionCard question={question()} initialContent="" onSave={vi.fn()} />);
    expect(screen.queryByLabelText('This answer is cited')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('This answer needs a source')).not.toBeInTheDocument();
  });

  it('reads back saved citations', () => {
    render(
      <QuestionCard
        question={question()}
        initialContent="answer"
        onSave={vi.fn()}
        citations={[{ kind: 'program', refId: 'p1', snippet: 'Our pantry program' }]}
      />,
    );
    expect(screen.getByLabelText('Citations')).toBeInTheDocument();
    expect(screen.getByText(/Our pantry program/i)).toBeInTheDocument();
  });
});
