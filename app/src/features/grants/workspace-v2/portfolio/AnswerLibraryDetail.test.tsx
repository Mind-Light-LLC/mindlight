import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AnswerLibraryDetail from './AnswerLibraryDetail';
import type { AnswerLibraryEntry, AnswerProvenance } from './answerLibraryModel';

const entry = (over: Partial<AnswerLibraryEntry> = {}): AnswerLibraryEntry => ({
  id: 'kb-a',
  label: 'Mission statement',
  text: 'We serve youth in Pasadena.',
  supersededAt: null,
  supersedeKind: null,
  ...over,
});

const provenance = (over: Partial<AnswerProvenance> = {}): AnswerProvenance => ({
  citedEvidence: [],
  applicationId: null,
  funderQuestion: null,
  isImported: false,
  fileInfo: null,
  section: null,
  ...over,
});

const handlers = () => ({ onAbandon: vi.fn(), onRestore: vi.fn() });

describe('AnswerLibraryDetail', () => {
  it('reads the answer in full and says plainly when no evidence was recorded', () => {
    render(<AnswerLibraryDetail entry={entry()} provenance={null} busy={false} {...handlers()} />);
    expect(
      screen.getByRole('article', { name: 'Selected answer: Mission statement' }),
    ).toBeVisible();
    expect(screen.getByText('We serve youth in Pasadena.')).toBeInTheDocument();
    expect(screen.getByText('No source evidence recorded for this answer.')).toBeInTheDocument();
    expect(screen.getByText('Available for Phil to reuse.')).toBeInTheDocument();
  });

  it('shows where an imported answer came from and the question it answered', () => {
    render(
      <AnswerLibraryDetail
        entry={entry()}
        provenance={provenance({
          isImported: true,
          fileInfo: { fileName: 'ford-2025.docx', fileId: 'f-1' },
          funderQuestion: 'Describe your mission.',
          section: 'Organization',
          citedEvidence: [
            { label: 'Annual report', source_type: 'document', snippet: 'Served 412 youth.' },
          ],
        })}
        busy={false}
        {...handlers()}
      />,
    );
    expect(screen.getByText(/Source: ford-2025\.docx\./)).toBeInTheDocument();
    expect(screen.getByText('Describe your mission.')).toBeInTheDocument();
    expect(screen.getByText('Section: Organization')).toBeInTheDocument();
    expect(screen.getByText('Annual report')).toBeInTheDocument();
    expect(screen.getByText('Served 412 youth.')).toBeInTheDocument();
    expect(screen.queryByText('No source evidence recorded for this answer.')).toBeNull();
  });

  it('retires a current answer and restores a retired one, by id', () => {
    const current = handlers();
    const { unmount } = render(
      <AnswerLibraryDetail entry={entry()} provenance={null} busy={false} {...current} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retire answer' }));
    expect(current.onAbandon).toHaveBeenCalledWith('kb-a');
    unmount();

    const retired = handlers();
    render(
      <AnswerLibraryDetail
        entry={entry({ supersededAt: '2026-08-01', supersedeKind: 'abandoned' })}
        provenance={null}
        busy={false}
        {...retired}
      />,
    );
    expect(screen.getByText('Retired. Phil will not reuse this.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restore for reuse' }));
    expect(retired.onRestore).toHaveBeenCalledWith('kb-a');
    expect(retired.onAbandon).not.toHaveBeenCalled();
  });

  it('disables the action while a change is in flight', () => {
    render(<AnswerLibraryDetail entry={entry()} provenance={null} busy {...handlers()} />);
    expect(screen.getByRole('button', { name: 'Retire answer' })).toBeDisabled();
  });
});
