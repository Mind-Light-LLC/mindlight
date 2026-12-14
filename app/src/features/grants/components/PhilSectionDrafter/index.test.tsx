import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PhilSectionDrafter, type PhilDraftSessionView } from './index';

function session(overrides: Partial<PhilDraftSessionView> = {}): PhilDraftSessionView {
  return {
    draft: '',
    marks: [],
    isDrafting: false,
    error: null,
    phase: 'rest',
    progress: null,
    sectionId: null,
    generateDraft: vi.fn().mockResolvedValue(undefined),
    retry: vi.fn().mockResolvedValue(undefined),
    isRevising: false,
    revise: vi.fn().mockResolvedValue(undefined),
    clearDraft: vi.fn(),
    ...overrides,
  };
}

const base = {
  nonprofitId: 'np-1',
  sectionTitle: 'Project Narrative',
  questionText: 'Describe your project goals.',
  sectionId: 'sec-1',
  onApproveDraft: vi.fn(),
};

describe('PhilSectionDrafter', () => {
  it('renders the door at rest', () => {
    render(<PhilSectionDrafter {...base} session={session()} />);
    expect(screen.getByTestId('draft-with-phil-button')).toBeInTheDocument();
    expect(screen.getByTestId('phil-section-drafter')).toHaveAttribute('data-phil-phase', 'rest');
  });

  it('asks the session to draft THIS section when the door is clicked', () => {
    const s = session();
    render(<PhilSectionDrafter {...base} session={s} opportunityId="opp-1" />);
    fireEvent.click(screen.getByTestId('draft-with-phil-button'));
    expect(s.generateDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'np-1',
        sectionTitle: 'Project Narrative',
        sectionId: 'sec-1',
        opportunityId: 'opp-1',
      }),
    );
  });

  it('shows what Phil is doing while the turn is open, and hides the door', () => {
    render(
      <PhilSectionDrafter
        {...base}
        session={session({
          phase: 'writing',
          isDrafting: true,
          sectionId: 'sec-1',
          progress: 'Phil is reading: mission ledger',
        })}
      />,
    );
    expect(screen.getByTestId('phil-drafting-indicator')).toHaveTextContent(
      'Phil is reading: mission ledger',
    );
    expect(screen.queryByTestId('draft-with-phil-button')).not.toBeInTheDocument();
  });

  it('reveals the draft with its numbered sources and offers Keep', () => {
    const onApproveDraft = vi.fn();
    render(
      <PhilSectionDrafter
        {...base}
        onApproveDraft={onApproveDraft}
        session={session({
          phase: 'ready',
          sectionId: 'sec-1',
          draft: 'Our mission serves 500 families.',
          marks: [{ n: 1, label: 'Mission', snippet: 'We serve.', raw: null }],
        })}
      />,
    );
    expect(screen.getByTestId('phil-draft-text')).toHaveTextContent(
      'Our mission serves 500 families.',
    );
    expect(screen.getByTestId('phil-citations')).toHaveTextContent('1Mission');
    expect(screen.getByTestId('phil-status')).toHaveTextContent('Draft ready, 1 source cited');
    fireEvent.click(screen.getByTestId('use-draft-button'));
    expect(onApproveDraft).toHaveBeenCalledWith('Our mission serves 500 families.');
  });

  it('Regenerate asks again and Discard clears the session', () => {
    const s = session({ phase: 'ready', sectionId: 'sec-1', draft: 'Text.' });
    render(<PhilSectionDrafter {...base} session={s} />);
    fireEvent.click(screen.getByTestId('regenerate-draft-button'));
    expect(s.generateDraft).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('discard-draft-button'));
    expect(s.clearDraft).toHaveBeenCalledTimes(1);
  });

  it('renders at rest when the shared session belongs to another section', () => {
    render(
      <PhilSectionDrafter
        {...base}
        session={session({ phase: 'ready', sectionId: 'sec-OTHER', draft: 'Not yours.' })}
      />,
    );
    expect(screen.getByTestId('draft-with-phil-button')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-draft-text')).not.toBeInTheDocument();
  });

  it("relays Phil's own words when it stopped for want of a source, with Try again", () => {
    const s = session({
      phase: 'need',
      sectionId: 'sec-1',
      error: 'I have no cited source for this section.',
    });
    render(<PhilSectionDrafter {...base} session={s} />);
    expect(screen.getByTestId('phil-drafter-error')).toHaveTextContent(
      'I have no cited source for this section.',
    );
    fireEvent.click(screen.getByTestId('retry-draft-button'));
    expect(s.retry).toHaveBeenCalledTimes(1);
  });

  it('points to the rail instead of repeating the message when the rail shows it', () => {
    render(
      <PhilSectionDrafter
        {...base}
        needShownInRail
        session={session({ phase: 'need', sectionId: 'sec-1', error: 'No source.' })}
      />,
    );
    expect(screen.getByTestId('phil-drafter-error')).toHaveTextContent('See the Data Library');
    expect(screen.getByTestId('phil-drafter-error')).not.toHaveTextContent('No source.');
  });

  it('keeps the draft on the sheet while a revise runs, and says Phil is revising', () => {
    render(
      <PhilSectionDrafter
        {...base}
        session={session({
          phase: 'writing',
          isDrafting: true,
          isRevising: true,
          sectionId: 'sec-1',
          draft: 'The draft being revised.',
        })}
      />,
    );
    expect(screen.getByTestId('phil-draft-text')).toHaveTextContent('The draft being revised.');
    expect(screen.getByTestId('phil-drafting-indicator')).toHaveTextContent('Phil is revising');
    expect(screen.queryByTestId('use-draft-button')).not.toBeInTheDocument();
  });

  it('a selected passage raises the popover, and a quick ask becomes a revise of that passage', () => {
    const s = session({
      phase: 'ready',
      sectionId: 'sec-1',
      draft: 'One sentence here. Another sentence follows it.',
    });
    render(<PhilSectionDrafter {...base} session={s} />);
    const text = screen.getByTestId('phil-draft-text');
    // jsdom has no layout; stand in for a real mouse selection inside the draft.
    const node = text.querySelector('p')?.firstChild as Text;
    const range = document.createRange();
    range.setStart(node, 0);
    range.setEnd(node, 18);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    fireEvent.mouseUp(text);
    expect(screen.getByTestId('passage-popover')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('passage-ask-tighten'));
    expect(s.revise).toHaveBeenCalledWith(
      'Make this passage shorter and more direct.',
      'One sentence here.',
    );
    expect(screen.queryByTestId('passage-popover')).not.toBeInTheDocument();
  });

  it('renders the door disabled with the reason when drafting is unavailable', () => {
    render(
      <PhilSectionDrafter
        {...base}
        session={session()}
        unavailableReason="Open this grant from your workspace to draft with Phil."
      />,
    );
    expect(screen.getByTestId('draft-with-phil-button')).toBeDisabled();
    expect(
      screen.getByText('Open this grant from your workspace to draft with Phil.'),
    ).toBeInTheDocument();
  });

  it('supports inline text editing inside DraftReveal while keeping GROUNDED IN chips visible', () => {
    const onApproveDraft = vi.fn();
    const onInlineEdit = vi.fn();
    const s = session({
      phase: 'ready',
      sectionId: 'sec-1',
      draft: 'Our studio serves 312 youth across four afternoons.',
    });
    render(
      <PhilSectionDrafter
        {...base}
        session={s}
        onApproveDraft={onApproveDraft}
        onInlineEdit={onInlineEdit}
        wordLimit={250}
      />,
    );

    expect(screen.getByTestId('phil-citations')).toHaveTextContent('GROUNDED IN');
    expect(screen.getByTestId('phil-citations')).toHaveTextContent('Form 990 · FY2024');

    fireEvent.click(screen.getByTestId('edit-draft-inline-button'));
    const editor = screen.getByTestId('draft-inline-editor');
    fireEvent.change(editor, {
      target: { value: 'Our studio serves 312 youth across five afternoons each week.' },
    });

    expect(onInlineEdit).toHaveBeenCalledWith(
      'Our studio serves 312 youth across five afternoons each week.',
    );
    expect(screen.getByTestId('draft-provenance-badge')).toHaveTextContent('Edited by you');
    expect(screen.getByTestId('phil-citations')).toHaveTextContent('Form 990 · FY2024');

    fireEvent.click(screen.getByTestId('use-draft-button'));
    expect(onApproveDraft).toHaveBeenCalledWith(
      'Our studio serves 312 youth across five afternoons each week.',
    );
  });
});
