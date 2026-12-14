/**
 * usePhilSectionDraft — unit tests
 */
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/features/phil', () => ({
  runPhilDashboardTacticalTurn: vi.fn(),
}));

import { usePhilSectionDraft } from './usePhilSectionDraft';
import { runPhilDashboardTacticalTurn } from '@/features/phil';

const mockTurn = runPhilDashboardTacticalTurn as ReturnType<typeof vi.fn>;

const ctx = {
  nonprofitId: 'np-1',
  sectionTitle: 'Project Narrative',
  questionText: 'Describe your project goals.',
  applicationName: 'Community Grant 2026',
  funderName: 'Test Foundation',
};

describe('usePhilSectionDraft', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns draft text from Phil response', async () => {
    mockTurn.mockResolvedValue({
      content: 'Our organization serves 500 families annually.',
      citations: [],
    });

    const { result } = renderHook(() => usePhilSectionDraft());

    await act(async () => {
      await result.current.generateDraft(ctx);
    });

    expect(result.current.draft).toBe('Our organization serves 500 families annually.');
    expect(result.current.isDrafting).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('shows attribution from Phil citations', async () => {
    mockTurn.mockResolvedValue({
      content: 'We serve the community.',
      citations: [{ label: 'Mission Statement', snippet: 'We exist to serve.' }],
    });

    const { result } = renderHook(() => usePhilSectionDraft());

    await act(async () => {
      await result.current.generateDraft(ctx);
    });

    expect(result.current.citations).toHaveLength(1);
    expect(result.current.citations[0].label).toBe('Mission Statement');
  });

  it('sets error state when Phil call throws', async () => {
    mockTurn.mockRejectedValue(new Error('Phil timed out'));

    const { result } = renderHook(() => usePhilSectionDraft());

    await act(async () => {
      await result.current.generateDraft(ctx);
    });

    expect(result.current.error).toBe('Phil timed out');
    expect(result.current.draft).toBe('');
    expect(result.current.isDrafting).toBe(false);
  });

  it('forwards the opportunity id and a one-entry inlineSections for the open section', async () => {
    // Without these two fields Phil has no grant in context and no named
    // deliverable, so it refuses the draft. This is the whole anchor.
    mockTurn.mockResolvedValue({ content: 'A grounded draft.', citations: [] });

    const { result } = renderHook(() => usePhilSectionDraft());

    await act(async () => {
      await result.current.generateDraft({
        ...ctx,
        opportunityId: 'opp-123',
        sectionId: 'sec-abc',
      });
    });

    expect(mockTurn).toHaveBeenCalledTimes(1);
    const args = mockTurn.mock.calls[0][0];
    expect(args.opportunityId).toBe('opp-123');
    expect(args.inlineSections).toEqual([
      {
        id: 'sec-abc',
        text: 'Describe your project goals.',
        section: 'Project Narrative',
      },
    ]);
  });

  it('sends no opportunity anchor and no sections when the caller has neither', async () => {
    // The honest posture: pass nothing rather than invent an id. The Edge then
    // refuses with a message naming the missing grant, which is the truth.
    mockTurn.mockResolvedValue({ content: 'x', citations: [] });

    const { result } = renderHook(() => usePhilSectionDraft());

    await act(async () => {
      await result.current.generateDraft(ctx);
    });

    const args = mockTurn.mock.calls[0][0];
    expect(args.opportunityId).toBeNull();
    expect(args.inlineSections).toEqual([]);
  });

  it('never sends an inline section without a section id', async () => {
    mockTurn.mockResolvedValue({ content: 'x', citations: [] });

    const { result } = renderHook(() => usePhilSectionDraft());

    await act(async () => {
      await result.current.generateDraft({ ...ctx, opportunityId: 'opp-123', sectionId: '   ' });
    });

    const args = mockTurn.mock.calls[0][0];
    expect(args.opportunityId).toBe('opp-123');
    expect(args.inlineSections).toEqual([]);
  });

  it('falls back to message.text for a turn that carries no grant_draft action', async () => {
    // A non-write skill answers in prose at envelope.message.text, with citations
    // at envelope.message.sourceCitations. Reading only the older keys rendered an
    // empty panel on every real turn, so this fallback stays.
    mockTurn.mockResolvedValue({
      status: 'completed',
      envelope: {
        message: {
          text: 'We mentor 500 youth each year.',
          sourceCitations: [
            { citationId: 'c1', label: 'Mission Statement', raw: { kind: 'ledger' } },
          ],
        },
      },
    });

    const { result } = renderHook(() => usePhilSectionDraft());

    await act(async () => {
      await result.current.generateDraft({ ...ctx, opportunityId: 'o1', sectionId: 's1' });
    });

    expect(result.current.draft).toBe('We mentor 500 youth each year.');
    expect(result.current.citations).toMatchObject([{ label: 'Mission Statement', snippet: '' }]);
    expect(result.current.error).toBeNull();
  });

  it('reads the drafted prose off draftAction, never the grant_draft result line', async () => {
    // grant_draft is a WRITE skill: message.text is its bookkeeping line and the
    // prose it wrote lives on artifacts.draftAction.payload.questionAnswers[id].
    // Showing message.text put "I drafted 1 cited answer" into the section editor,
    // and "Use this draft" would have written that sentence into an application.
    mockTurn.mockResolvedValue({
      status: 'completed',
      skill: { name: 'grant_draft' },
      envelope: {
        message: {
          text: 'I drafted 1 cited answer for this application. Review and approve it before submission.',
          sourceCitations: [
            { citationId: 'c1', label: 'Mission Statement', raw: { kind: 'ledger' } },
          ],
        },
        artifacts: {
          draftAction: {
            kind: 'grant_draft',
            opportunityId: 'o1',
            citedQuestionCount: 1,
            payload: {
              questionAnswers: {
                s1: {
                  content: 'Los Angeles County food insecurity reached 25.4 percent in 2025.',
                  word_count: 10,
                  ai_assisted: true,
                },
              },
            },
          },
        },
      },
    });

    const { result } = renderHook(() => usePhilSectionDraft());

    await act(async () => {
      await result.current.generateDraft({ ...ctx, opportunityId: 'o1', sectionId: 's1' });
    });

    expect(result.current.draft).toBe(
      'Los Angeles County food insecurity reached 25.4 percent in 2025.',
    );
    expect(result.current.error).toBeNull();
    expect(result.current.citations).toMatchObject([{ label: 'Mission Statement', snippet: '' }]);
  });

  it('treats a grant_draft turn that dropped this section as an error, not a draft', async () => {
    // The skill grounded other sections but had no citable source for this one, so
    // it left it out of questionAnswers. message.text names that; an empty panel
    // would not, and the result line is not a draft.
    const line =
      'I drafted 0 cited answers for this application. ' +
      'I left 1 section(s) blank because I had no source to ground them. ' +
      'Review and approve it before submission.';
    mockTurn.mockResolvedValue({
      status: 'completed',
      envelope: {
        message: { text: line, sourceCitations: [] },
        artifacts: {
          draftAction: { kind: 'grant_draft', payload: { questionAnswers: {} } },
        },
      },
    });

    const { result } = renderHook(() => usePhilSectionDraft());

    await act(async () => {
      await result.current.generateDraft({ ...ctx, opportunityId: 'o1', sectionId: 's1' });
    });

    expect(result.current.draft).toBe('');
    expect(result.current.error).toBe(line);
  });

  it('surfaces an abstain as an error, never as draft text', async () => {
    // A refusal pasted into a grant application would be a disaster. It names its
    // own cause and next action, so it belongs in the error slot verbatim.
    const refusal =
      'I do not have a grant opportunity in context. ' +
      'Open the grant you want me to draft, then ask again.';
    mockTurn.mockResolvedValue({
      status: 'abstained',
      envelope: { message: { text: refusal, sourceCitations: [] } },
    });

    const { result } = renderHook(() => usePhilSectionDraft());

    await act(async () => {
      await result.current.generateDraft(ctx);
    });

    expect(result.current.error).toBe(refusal);
    expect(result.current.draft).toBe('');
    expect(result.current.citations).toEqual([]);
  });

  it('never leaves a blocked turn looking like a silent success', async () => {
    mockTurn.mockResolvedValue({ status: 'blocked', envelope: { message: { text: '' } } });

    const { result } = renderHook(() => usePhilSectionDraft());

    await act(async () => {
      await result.current.generateDraft(ctx);
    });

    expect(result.current.draft).toBe('');
    expect(result.current.error).toBeTruthy();
  });

  it('relays runtime progress frames as the phase and the live line, then settles ready', async () => {
    mockTurn.mockImplementation(
      async (args: { streamHandlers?: { onProgressFrame?: (f: unknown) => void } }) => {
        args.streamHandlers?.onProgressFrame?.({
          type: 'tool_start',
          payload: { name: 'read_mission_ledger' },
        });
        return {
          status: 'completed',
          envelope: {
            message: {
              text: 'We mentor 500 youth each year.',
              sourceCitations: [
                { citationId: 'c1', label: 'Mission', raw: { kind: 'ledger', rowId: 'r1' } },
                { citationId: 'c2', label: 'Mission', raw: { kind: 'ledger', rowId: 'r1' } },
              ],
            },
          },
        };
      },
    );

    const { result } = renderHook(() => usePhilSectionDraft());
    expect(result.current.phase).toBe('rest');

    await act(async () => {
      await result.current.generateDraft({ ...ctx, opportunityId: 'o1', sectionId: 's1' });
    });

    expect(result.current.phase).toBe('ready');
    expect(result.current.sectionId).toBe('s1');
    // Two citations of one row are ONE numbered source.
    expect(result.current.marks).toEqual([
      { n: 1, label: 'Mission', snippet: '', raw: { kind: 'ledger', rowId: 'r1' } },
    ]);
    // The live line is cleared once the turn settles.
    expect(result.current.progress).toBeNull();
    expect(mockTurn.mock.calls[0][0].streamHandlers).toBeDefined();
  });

  it('a refusal lands in the need phase, and retry re-runs the same request', async () => {
    mockTurn.mockResolvedValue({
      status: 'abstained',
      envelope: { message: { text: 'I do not have a grant opportunity in context.' } },
    });

    const { result } = renderHook(() => usePhilSectionDraft());
    await act(async () => {
      await result.current.generateDraft({ ...ctx, sectionId: 's1' });
    });
    expect(result.current.phase).toBe('need');
    expect(result.current.error).toBe('I do not have a grant opportunity in context.');

    await act(async () => {
      await result.current.retry();
    });
    expect(mockTurn).toHaveBeenCalledTimes(2);
    expect(mockTurn.mock.calls[1][0].inlineSections).toEqual(
      mockTurn.mock.calls[0][0].inlineSections,
    );
  });

  it('revise sends the draft on the sheet plus the instruction, keeps the draft while it runs, and replaces it on return', async () => {
    const grounded = (content: string) => ({
      status: 'completed',
      envelope: {
        message: { text: 'I drafted 1 cited answer.', sourceCitations: [] },
        artifacts: {
          draftAction: { kind: 'grant_draft', payload: { questionAnswers: { s1: { content } } } },
        },
      },
    });
    mockTurn.mockResolvedValueOnce(grounded('First draft, a little long.'));
    const { result } = renderHook(() => usePhilSectionDraft());
    await act(async () => {
      await result.current.generateDraft({ ...ctx, opportunityId: 'o1', sectionId: 's1' });
    });
    expect(result.current.draft).toBe('First draft, a little long.');

    let release: (v: unknown) => void = () => undefined;
    mockTurn.mockImplementationOnce(() => new Promise((r) => (release = r)));
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.revise(
        'Make this passage shorter and more direct.',
        'a little long',
      );
    });
    // Mid-flight: the draft is still on the sheet, flagged as a revise.
    expect(result.current.isRevising).toBe(true);
    expect(result.current.draft).toBe('First draft, a little long.');
    const sent = mockTurn.mock.calls[1][0];
    expect(sent.revise).toEqual({
      sectionId: 's1',
      priorText: 'First draft, a little long.',
      instruction:
        'Rewrite only this passage: "a little long". Make this passage shorter and more direct. Keep every other sentence exactly as it is.',
    });
    expect(sent.userMessage).toMatch(/^Revise the draft/);

    await act(async () => {
      release(grounded('First draft, tight.'));
      await pending;
    });
    expect(result.current.draft).toBe('First draft, tight.');
    expect(result.current.isRevising).toBe(false);
    expect(result.current.phase).toBe('ready');
  });

  it('a refusal on a revise keeps the draft on the sheet with the reason', async () => {
    mockTurn.mockResolvedValueOnce({
      status: 'completed',
      envelope: {
        message: { text: 'ok', sourceCitations: [] },
        artifacts: {
          draftAction: {
            kind: 'grant_draft',
            payload: { questionAnswers: { s1: { content: 'Kept.' } } },
          },
        },
      },
    });
    const { result } = renderHook(() => usePhilSectionDraft());
    await act(async () => {
      await result.current.generateDraft({ ...ctx, opportunityId: 'o1', sectionId: 's1' });
    });
    mockTurn.mockResolvedValueOnce({
      status: 'abstained',
      envelope: { message: { text: 'I could not ground that change.' } },
    });
    await act(async () => {
      await result.current.revise('Add a figure nobody has.');
    });
    expect(result.current.draft).toBe('Kept.');
    expect(result.current.phase).toBe('need');
    expect(result.current.error).toBe('I could not ground that change.');
  });

  it('clearDraft resets state', async () => {
    mockTurn.mockResolvedValue({ content: 'Some draft.', citations: [] });

    const { result } = renderHook(() => usePhilSectionDraft());

    await act(async () => {
      await result.current.generateDraft(ctx);
    });

    act(() => {
      result.current.clearDraft();
    });

    expect(result.current.draft).toBe('');
    expect(result.current.error).toBeNull();
  });
});
