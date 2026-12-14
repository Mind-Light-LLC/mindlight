import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { IngestSummary } from '@api';
import {
  PHIL_STAGE_DOCUMENT_EVENT,
  type StageDocumentUpdatesDetail,
} from '../utils/stageDocumentUpdates';
import { IngestSummaryCard } from './IngestSummaryCard';

vi.mock('@api', () => ({
  applyDerivedFiling: vi.fn().mockResolvedValue({ error: null }),
}));

const readableSummary: IngestSummary = {
  workspaceFileId: 'wf-award-1',
  status: 'succeeded',
  tier: 'pdf_textlayer',
  title: 'Hearst Award Letter',
  documentType: 'award_letter',
  discipline: 'development',
  folder: 'grant-proposals',
  confidence: 0.92,
  summary: 'Confirms a $75,000 restricted grant award.',
  facts: [{ fact: 'Award amount: $75,000', evidenceQuote: 'We award $75,000.' }],
  previousTitle: 'scan_01.pdf',
};

describe('IngestSummaryCard Stage workspace updates CTA', () => {
  it('dispatches mindlight:phil-stage-document and open-phil when clicked on a read document', () => {
    const stagedEvents: StageDocumentUpdatesDetail[] = [];
    const openPhilEvents: Array<Record<string, unknown>> = [];
    const onStage = (e: Event) => {
      stagedEvents.push((e as CustomEvent<StageDocumentUpdatesDetail>).detail);
    };
    const onOpenPhil = (e: Event) => {
      openPhilEvents.push((e as CustomEvent<Record<string, unknown>>).detail);
    };
    window.addEventListener(PHIL_STAGE_DOCUMENT_EVENT, onStage);
    window.addEventListener('open-phil', onOpenPhil);

    try {
      render(<IngestSummaryCard summary={readableSummary} onDismiss={vi.fn()} offset={0} />);
      fireEvent.click(screen.getByRole('button', { name: 'Stage workspace updates' }));

      expect(stagedEvents).toEqual([
        {
          workspaceFileId: 'wf-award-1',
          title: 'Hearst Award Letter',
          documentType: 'award_letter',
          discipline: 'development',
        },
      ]);
      expect(openPhilEvents).toHaveLength(1);
      expect(openPhilEvents[0]).toMatchObject({
        modeKey: 'phil',
        submitImmediately: true,
        sourceContext: {
          source: 'workspace_file_stage',
          workspaceFileId: 'wf-award-1',
          title: 'Hearst Award Letter',
          documentType: 'award_letter',
          discipline: 'development',
        },
      });
    } finally {
      window.removeEventListener(PHIL_STAGE_DOCUMENT_EVENT, onStage);
      window.removeEventListener('open-phil', onOpenPhil);
    }
  });

  it('hides Stage workspace updates when the file could not be read', () => {
    render(
      <IngestSummaryCard
        summary={{ ...readableSummary, tier: 'none', title: null, summary: null, facts: [] }}
        onDismiss={vi.fn()}
        offset={0}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Stage workspace updates' })).toBeNull();
  });
});
