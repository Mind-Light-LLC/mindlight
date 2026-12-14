import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import NofoDocumentCard from './NofoDocumentCard';
import type { UploadedNofoDocument } from '../../types/intake';

function doc(overrides: Partial<UploadedNofoDocument> = {}): UploadedNofoDocument {
  return {
    fileName: 'hrsa-nofo-2026.pdf',
    sizeBytes: 2_400_000,
    pageCount: 64,
    charCount: 118_400,
    uploadedAt: '2026-07-21T12:00:00.000Z',
    applicationId: 'app-1',
    grantTitle: 'Rural Health Outreach',
    deadline: '2026-05-01',
    coverage: {
      totalChars: 118_400,
      charsRead: 118_400,
      chunkCount: 5,
      chunksFailed: 0,
      complete: true,
    },
    extracted: {
      requirements: 23,
      requiredDocuments: 9,
      hiddenRequirements: 3,
      narrativePrompts: 7,
      financialPrompts: 2,
      funderQuestions: 11,
      milestones: 4,
      eligibilityCriteria: 2,
      eligibilityWarnings: 1,
    },
    eligibilityError: null,
    isEligible: true,
    ...overrides,
  };
}

function renderCard(document: UploadedNofoDocument = doc()) {
  const onOpenWorkspace = vi.fn();
  const onReplace = vi.fn();
  const onDismiss = vi.fn();
  render(
    <NofoDocumentCard
      document={document}
      onOpenWorkspace={onOpenWorkspace}
      onReplace={onReplace}
      onDismiss={onDismiss}
    />,
  );
  return { onOpenWorkspace, onReplace, onDismiss };
}

describe('NofoDocumentCard', () => {
  it('states that one document is uploaded and names it', () => {
    renderCard();
    expect(screen.getByText('1 document uploaded')).toBeInTheDocument();
    expect(screen.getByText('hrsa-nofo-2026.pdf')).toBeInTheDocument();
    expect(screen.getByText('64 pages · 2.3 MB · Rural Health Outreach')).toBeInTheDocument();
  });

  it('shows the counts pulled out of the document', () => {
    renderCard();
    expect(screen.getByText('Requirements')).toBeInTheDocument();
    expect(screen.getByText('23')).toBeInTheDocument();
    expect(screen.getByText('Questions for the funder')).toBeInTheDocument();
    expect(screen.getByText('11')).toBeInTheDocument();
  });

  it('hides counts that came back empty rather than showing a row of zeros', () => {
    renderCard(
      doc({
        extracted: {
          requirements: 5,
          requiredDocuments: 0,
          hiddenRequirements: 0,
          narrativePrompts: 0,
          financialPrompts: 0,
          funderQuestions: 0,
          milestones: 0,
          eligibilityCriteria: 0,
          eligibilityWarnings: 0,
        },
      }),
    );
    expect(screen.getByText('Requirements')).toBeInTheDocument();
    expect(screen.queryByText('Required documents')).not.toBeInTheDocument();
  });

  it('confirms a full read when coverage is complete', () => {
    renderCard();
    expect(screen.getByText(/Read end to end/)).toBeInTheDocument();
  });

  it('says plainly when only part of the document was read', () => {
    renderCard(
      doc({
        coverage: {
          totalChars: 400_000,
          charsRead: 240_000,
          chunkCount: 8,
          chunksFailed: 0,
          complete: false,
        },
      }),
    );
    expect(screen.getByText(/Read about 60%/)).toBeInTheDocument();
    expect(screen.queryByText(/Read end to end/)).not.toBeInTheDocument();
  });

  it('surfaces an unfinished eligibility check instead of implying a verdict', () => {
    renderCard(doc({ isEligible: null, eligibilityError: 'Eligibility unavailable' }));
    expect(screen.getByText(/Eligibility check did not finish/)).toBeInTheDocument();
  });

  it('opens the workspace for the application the upload created', () => {
    const { onOpenWorkspace } = renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Open the workspace' }));
    expect(onOpenWorkspace).toHaveBeenCalledWith('app-1');
  });

  it('offers a second upload and a dismiss', () => {
    const { onReplace, onDismiss } = renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Upload another' }));
    expect(onReplace).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss uploaded document' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('NofoDocumentCard deadline rendering', () => {
  it('shows a date-only deadline on its own day, not the day before', () => {
    renderCard(doc({ deadline: '2026-05-01' }));
    expect(screen.getByText(/May 1, 2026/)).toBeInTheDocument();
  });

  it('omits the deadline line when the NOFO stated none', () => {
    renderCard(doc({ deadline: null }));
    expect(screen.queryByText(/Application deadline/)).not.toBeInTheDocument();
  });
});
