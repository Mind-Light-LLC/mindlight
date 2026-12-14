import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { buildGroundingPillars } from './groundingModel';

/**
 * AnswerStudio lists each NOFO question as a QuestionCard alongside the grounding
 * pillars, persists edits via useAnswerDraft, and inserts grounding facts into
 * the active card. We mock the two hooks so the suite needs no live query client.
 */

const saveAnswer = vi.fn().mockResolvedValue(undefined);
const groundingState: {
  pillars: ReturnType<typeof buildGroundingPillars>;
  loading: boolean;
  error: string | null;
} = {
  pillars: buildGroundingPillars({
    mission: { mission_statement: 'We end hunger' },
    pillars: [],
    roster: [],
    programs: [],
  }),
  loading: false,
  error: null,
};

vi.mock('../../hooks/useAnswerDraft', () => ({
  useAnswerDraft: () => ({ saveAnswer, saving: false, error: null }),
}));

vi.mock('../../hooks/useGroundingPillars', () => ({
  useGroundingPillars: () => groundingState,
}));

import AnswerStudio from './AnswerStudio';

describe('AnswerStudio', () => {
  beforeEach(() => {
    saveAnswer.mockClear();
    groundingState.loading = false;
    groundingState.error = null;
  });

  it('shows the empty state when there are no questions or answers', () => {
    render(<AnswerStudio applicationId="app1" questionAnswers={null} />);
    expect(screen.getByText(/No questions yet for this application/i)).toBeInTheDocument();
    expect(screen.getByText('No questions yet')).toBeInTheDocument();
  });

  it('focuses one question at a time with a switcher and supports Show all', () => {
    const qa = {
      'Statement of need': { content: 'We serve the community', word_count: 4 },
      'Budget narrative': { content: '' },
    };
    render(<AnswerStudio applicationId="app1" questionAnswers={qa} />);
    expect(screen.getByRole('heading', { name: 'Statement of need' })).toBeInTheDocument();
    expect(screen.getByText('1 of 2 answered')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Q2.*Budget narrative/i }));
    expect(screen.getByRole('heading', { name: 'Budget narrative' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Show all \(2\)/i }));
    expect(screen.getByRole('heading', { name: 'Statement of need' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Budget narrative' })).toBeInTheDocument();
  });

  it('says once, in plain words, that Phil drafts and the writer keeps', () => {
    render(<AnswerStudio applicationId="app1" questionAnswers={{ q1: { content: 'x' } }} />);
    expect(
      screen.getByText(/Phil can draft for you; nothing is saved until you keep it/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/advisory/i)).not.toBeInTheDocument();
  });

  it('never shows an answer key as a heading', () => {
    // A bare application keys its answers by slug. The heading is the slug's
    // plain words, and the Sources list names the same title.
    render(
      <AnswerStudio
        applicationId="app1"
        questionAnswers={{ q_need: { content: 'Park access is in the lowest quartile.' } }}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Need' })).toBeInTheDocument();
    expect(screen.queryByText('q_need')).not.toBeInTheDocument();
  });

  it('persists an edited answer through the save hook (primary interaction)', async () => {
    render(<AnswerStudio applicationId="app1" questionAnswers={{ need: { content: 'old' } }} />);
    const textarea = screen.getByLabelText('Answer for need');
    fireEvent.change(textarea, { target: { value: 'new answer' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save answer' }));
    await waitFor(() => expect(saveAnswer).toHaveBeenCalledWith('need', 'new answer'));
  });

  it('inserts a grounding fact into the focused question card', () => {
    render(<AnswerStudio applicationId="app1" questionAnswers={{ need: { content: '' } }} />);
    const textarea = screen.getByLabelText('Answer for need') as HTMLTextAreaElement;
    fireEvent.focus(textarea);
    fireEvent.click(screen.getByRole('button', { name: /Insert Mission fact/i }));
    expect(textarea.value).toContain('We end hunger');
  });

  it('shows the grounding error state', () => {
    groundingState.error = 'boom';
    render(<AnswerStudio applicationId="app1" questionAnswers={{ q1: { content: 'x' } }} />);
    expect(screen.getByText(/Could not load your records: boom/i)).toBeInTheDocument();
  });

  it('renders the Sources card in plain words when answers exist', () => {
    const qa = { a: { content: 'answered and cited' } };
    const evidence = { a: [{ kind: 'program', ref_id: 'r1', snippet: 's' }] };
    render(<AnswerStudio applicationId="app1" questionAnswers={qa} citedEvidence={evidence} />);
    expect(screen.getByLabelText('Sources')).toBeInTheDocument();
    expect(screen.getByText('Your answer is backed by a record.')).toBeInTheDocument();
  });

  it('shows the honest empty Sources state when nothing is answered', () => {
    render(<AnswerStudio applicationId="app1" questionAnswers={null} />);
    expect(screen.getByLabelText('Sources')).toBeInTheDocument();
    expect(screen.getByText(/Nothing to back yet/i)).toBeInTheDocument();
  });
});
