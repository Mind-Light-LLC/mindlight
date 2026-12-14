/**
 * GrantIntakeUploader component tests.
 * Mocks extractGrantPdfPlainText, grantsApi, and the pure mapper.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import GrantIntakeUploader from './GrantIntakeUploader';

// ── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('../utils/extractGrantPdfText', () => ({
  extractGrantPdfPlainText: vi.fn(),
}));

vi.mock('@api', () => ({
  grantsApi: {
    parseRfpIntake: vi.fn(),
    findApplicationIdByGrant: vi.fn(),
    scaffoldWorkspace: vi.fn(),
  },
}));

// Mock the pure mapper so scaffold derives empty seeds in tests
vi.mock('../intake/buildWorkspaceFromExtract', () => ({
  buildWorkspaceFromExtract: vi.fn().mockReturnValue({ sections: [], milestones: [] }),
}));

import { extractGrantPdfPlainText } from '../utils/extractGrantPdfText';
import { grantsApi } from '@api';

const mockExtract = vi.mocked(extractGrantPdfPlainText);
const mockParse = vi.mocked(grantsApi.parseRfpIntake);
const mockFindApp = vi.mocked(grantsApi.findApplicationIdByGrant);
const mockScaffold = vi.mocked(grantsApi.scaffoldWorkspace);

// ── Helpers ──────────────────────────────────────────────────────────────────

function makePdfFile(name = 'test.pdf'): File {
  return new File(['%PDF-1.4 fake pdf content'], name, { type: 'application/pdf' });
}

function makeTxtFile(): File {
  return new File(['not a pdf'], 'document.txt', { type: 'text/plain' });
}

const DEFAULT_PROPS = {
  nonprofitId: 'np-123',
  onComplete: vi.fn(),
  onCancel: vi.fn(),
};

// ── Tests ────────────────────────────────────────────────────────────────────

describe('GrantIntakeUploader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExtract.mockResolvedValue('Extracted PDF text with enough content here.');
    mockParse.mockResolvedValue({
      data: {
        ok: true,
        grant: { id: 'grant-xyz', title: 'Test Grant', solicitation_parsed: {} },
        intake: {
          hasApplicationTasks: false,
          narrativePromptCount: 0,
          financialPromptCount: 0,
          meetingQuestionsCount: 0,
        },
      },
      error: null,
    });
    mockFindApp.mockResolvedValue('app-abc');
    mockScaffold.mockResolvedValue({ sectionIds: [], milestoneIds: [], skipped: false });
  });

  it('renders in idle state with a drop zone and file input', () => {
    render(<GrantIntakeUploader {...DEFAULT_PROPS} />);
    expect(screen.getByText(/Drop your NOFO or RFP PDF here/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Upload PDF/i)).toBeInTheDocument();
  });

  it('rejects an unsupported file type with invalid_type error message', async () => {
    render(<GrantIntakeUploader {...DEFAULT_PROPS} />);
    const input = screen.getByLabelText(/Upload PDF/i) as HTMLInputElement;
    expect(input.getAttribute('accept')).toContain('.docx');
    expect(input.getAttribute('accept')).toContain('.doc');

    await act(async () => {
      fireEvent.change(input, { target: { files: [makeTxtFile()] } });
    });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText(/Please upload a PDF or Word/i)).toBeInTheDocument();
    });
  });

  it('accepts a .docx NOFO document and completes intake', async () => {
    const onComplete = vi.fn();
    render(<GrantIntakeUploader {...DEFAULT_PROPS} onComplete={onComplete} />);
    const input = screen.getByLabelText(/Upload PDF/i);
    const docxFile = new File(
      ['Notice of Funding Opportunity: Youth Mental Health Grant FY2026'],
      'county-nofo.docx',
      { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
    );

    await act(async () => {
      fireEvent.change(input, { target: { files: [docxFile] } });
    });

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledWith(
        'app-abc',
        expect.objectContaining({ id: 'grant-xyz' }),
      );
    });
    expect(mockParse).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'np-123',
        fileName: 'county-nofo.docx',
        titleGuess: 'County Nofo',
      }),
    );
  });

  it('happy path: valid PDF transitions through all states and calls onComplete', async () => {
    const onComplete = vi.fn();
    render(<GrantIntakeUploader {...DEFAULT_PROPS} onComplete={onComplete} />);
    const input = screen.getByLabelText(/Upload PDF/i);

    await act(async () => {
      fireEvent.change(input, { target: { files: [makePdfFile()] } });
    });

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledWith(
        'app-abc',
        expect.objectContaining({ id: 'grant-xyz' }),
      );
    });

    expect(mockExtract).toHaveBeenCalledTimes(1);
    expect(mockParse).toHaveBeenCalledTimes(1);
    expect(mockFindApp).toHaveBeenCalledWith('np-123', 'grant-xyz');
    expect(mockScaffold).toHaveBeenCalledTimes(1);
  });

  it('parse failure: sets error state with parse_failure message from invoke error', async () => {
    mockParse.mockResolvedValueOnce({
      data: null,
      error: { message: 'Could not parse structured data from this RFP.' },
    });

    render(<GrantIntakeUploader {...DEFAULT_PROPS} />);
    const input = screen.getByLabelText(/Upload PDF/i);

    await act(async () => {
      fireEvent.change(input, { target: { files: [makePdfFile()] } });
    });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });

  it('retry button in error state resets to idle', async () => {
    mockExtract.mockRejectedValueOnce(new Error('PDF read failed'));

    render(<GrantIntakeUploader {...DEFAULT_PROPS} />);
    const input = screen.getByLabelText(/Upload PDF/i);

    await act(async () => {
      fireEvent.change(input, { target: { files: [makePdfFile()] } });
    });

    await waitFor(() => screen.getByRole('alert'));

    fireEvent.click(screen.getByText(/Try again/i));

    await waitFor(() => {
      expect(screen.getByText(/Drop your NOFO or RFP PDF here/i)).toBeInTheDocument();
    });
  });

  it('GrantIntakeFeed is rendered during active states', async () => {
    // Slow the parse so we can assert feed is visible
    let resolveParse!: (v: unknown) => void;
    mockParse.mockImplementationOnce(
      () =>
        new Promise((res) => {
          resolveParse = res;
        }),
    );

    render(<GrantIntakeUploader {...DEFAULT_PROPS} />);
    const input = screen.getByLabelText(/Upload PDF/i);

    act(() => {
      fireEvent.change(input, { target: { files: [makePdfFile()] } });
    });

    // Feed should be visible while parsing
    await waitFor(() => {
      expect(screen.getByText(/Extracting funder questions/i)).toBeInTheDocument();
    });

    // Resolve the parse
    act(() => {
      resolveParse({
        data: {
          grant: { id: 'g1', solicitation_parsed: {} },
          intake: {
            hasApplicationTasks: false,
            narrativePromptCount: 0,
            financialPromptCount: 0,
            meetingQuestionsCount: 0,
          },
        },
        error: null,
      });
    });
  });

  it('cancel button calls onCancel', () => {
    const onCancel = vi.fn();
    render(<GrantIntakeUploader {...DEFAULT_PROPS} onCancel={onCancel} />);
    fireEvent.click(screen.getByText('Cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
