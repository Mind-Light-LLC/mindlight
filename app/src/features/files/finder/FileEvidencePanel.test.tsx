import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FileEvidencePanel } from './FileEvidencePanel';
import {
  PHIL_STAGE_DOCUMENT_EVENT,
  type StageDocumentUpdatesDetail,
} from '../utils/stageDocumentUpdates';
import type { FileEvidence } from '@api/fileEvidence';

const evidence: FileEvidence = {
  status: 'succeeded',
  extractionTier: 'pdf',
  summary: null,
  sourceRevision: 'sha256:' + 'a'.repeat(64),
  readAt: '2026-09-11T10:00:00Z',
  truncated: false,
  derivationTruncated: false,
  needsRefresh: false,
  facts: [
    {
      fact: 'Award amount: $50,000.',
      quote: 'The award is $50,000.',
      reviewStatus: 'proposed',
      evidenceStatus: 'located',
      locations: ['Page 3'],
    },
  ],
};
const props = { loading: false, error: null, evidence, onRefresh: vi.fn() };

describe('source evidence review', () => {
  it('can refresh a selected file while extraction is unavailable or after it succeeds', () => {
    const onRefresh = vi.fn();
    const { rerender } = render(
      <FileEvidencePanel {...props} evidence={null} onRefresh={onRefresh} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Refresh evidence' }));
    rerender(<FileEvidencePanel {...props} onRefresh={onRefresh} />);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh evidence' }));
    expect(onRefresh).toHaveBeenCalledTimes(2);
  });
  it('labels the statement proposed and exposes its quote and exact location', () => {
    render(<FileEvidencePanel {...props} />);
    expect(screen.getByText(/Proposed statement/)).toBeInTheDocument();
    expect(screen.getByText('Page 3')).toBeInTheDocument();
    expect(screen.getByText('The award is $50,000.')).toBeInTheDocument();
    expect(screen.queryByText(/verified fact/i)).not.toBeInTheDocument();
  });
  it('makes incomplete extraction visible', () => {
    render(<FileEvidencePanel {...props} evidence={{ ...evidence, truncated: true }} />);
    expect(screen.getByText(/Only part of this file was read/)).toBeInTheDocument();
  });
  it('shows a changed file record as needing a fresh review', () => {
    render(<FileEvidencePanel {...props} evidence={{ ...evidence, needsRefresh: true }} />);
    expect(screen.getByText(/changed since this extraction/)).toBeInTheDocument();
  });
  it('does not show old facts during loading or failure', () => {
    const { rerender } = render(<FileEvidencePanel {...props} loading />);
    expect(screen.queryByText('Award amount: $50,000.')).not.toBeInTheDocument();
    rerender(<FileEvidencePanel {...props} error="Could not load source evidence." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load source evidence.');
    expect(screen.queryByText('Award amount: $50,000.')).not.toBeInTheDocument();
  });
  it('distinguishes no extraction from failed reading', () => {
    const { rerender } = render(<FileEvidencePanel {...props} evidence={null} />);
    expect(screen.getByText(/No extraction is available/)).toBeInTheDocument();
    rerender(
      <FileEvidencePanel {...props} evidence={{ ...evidence, status: 'failed', facts: [] }} />,
    );
    expect(screen.getByText(/could not be read/)).toBeInTheDocument();
    rerender(
      <FileEvidencePanel {...props} evidence={{ ...evidence, status: 'unsupported', facts: [] }} />,
    );
    expect(screen.getByText(/could not be read/)).toBeInTheDocument();
  });
  it('stages workspace updates from succeeded evidence when fileId is supplied', () => {
    const staged: StageDocumentUpdatesDetail[] = [];
    const openPhil: Array<Record<string, unknown>> = [];
    const onStage = (e: Event) =>
      staged.push((e as CustomEvent<StageDocumentUpdatesDetail>).detail);
    const onOpenPhil = (e: Event) =>
      openPhil.push((e as CustomEvent<Record<string, unknown>>).detail);
    window.addEventListener(PHIL_STAGE_DOCUMENT_EVENT, onStage);
    window.addEventListener('open-phil', onOpenPhil);

    try {
      render(
        <FileEvidencePanel
          {...props}
          fileId="550e8400-e29b-41d4-a716-446655440000"
          fileTitle="Award Letter.pdf"
          discipline="development"
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Stage workspace updates' }));
      expect(staged).toEqual([
        {
          workspaceFileId: '550e8400-e29b-41d4-a716-446655440000',
          title: 'Award Letter.pdf',
          documentType: null,
          discipline: 'development',
        },
      ]);
      expect(openPhil).toHaveLength(1);
    } finally {
      window.removeEventListener(PHIL_STAGE_DOCUMENT_EVENT, onStage);
      window.removeEventListener('open-phil', onOpenPhil);
    }
  });
});
