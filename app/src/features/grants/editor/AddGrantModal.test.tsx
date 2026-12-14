import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// ── Mock Framer Motion ─────────────────────────────────────────────────────
vi.mock('framer-motion', () => ({
  motion: {
    div: React.forwardRef(({ children, ...props }, ref) => (
      <div ref={ref} {...props}>
        {children}
      </div>
    )),
    button: React.forwardRef(({ children, ...props }, ref) => (
      <button ref={ref} {...props}>
        {children}
      </button>
    )),
  },
  AnimatePresence: ({ children }) => <>{children}</>,
}));

// ── Mock API ────────────────────────────────────────────────────────────────
const mockCreateOpportunity = vi.fn();
const mockUpsertApplication = vi.fn();

vi.mock('@api', () => ({
  grantsApi: {
    createOpportunity: (...args) => mockCreateOpportunity(...args),
    upsertApplication: (...args) => mockUpsertApplication(...args),
  },
}));

import AddGrantModal from './AddGrantModal';

const MOCK_NONPROFIT = { id: 'np-123', name: 'Test Org' };

describe('AddGrantModal Integration', () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, cacheTime: 0 } },
  });

  const renderModal = (props = {}) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <AddGrantModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          nonprofit={MOCK_NONPROFIT}
          {...props}
        />
      </QueryClientProvider>,
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // Default success responses
    mockCreateOpportunity.mockImplementation(async () => {
      return { data: { id: 'grant-456' }, error: null };
    });
    mockUpsertApplication.mockResolvedValue({ data: {}, error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves the link and records only what is actually known', async () => {
    const onSuccess = vi.fn();
    renderModal({ onSuccess });

    const input = screen.getByPlaceholderText(/https:\/\/grants.gov/i);
    fireEvent.change(input, { target: { value: 'https://grants.gov/opportunity/stem-grant' } });
    fireEvent.click(screen.getByText('Save link'));

    await waitFor(
      () => {
        expect(mockCreateOpportunity).toHaveBeenCalledWith(
          expect.objectContaining({
            url: 'https://grants.gov/opportunity/stem-grant',
            // The host the link came from, not a funder identity inferred from it.
            funder_name: 'grants.gov',
            submitted_by_nonprofit_id: 'np-123',
          }),
        );
      },
      { timeout: 4000 },
    );

    await waitFor(
      () => {
        expect(screen.getByText(/Saved/i)).toBeInTheDocument();
      },
      { timeout: 4000 },
    );
    await waitFor(
      () => {
        expect(onSuccess).toHaveBeenCalled();
      },
      { timeout: 4000 },
    );
  });

  it('invents neither a funder identity nor a title from the URL', async () => {
    // The old path appended "Foundation" to any host, and title-cased the last
    // path segment into a grant name. Both asserted facts nobody had checked.
    renderModal();

    fireEvent.change(screen.getByPlaceholderText(/https:\/\/grants.gov/i), {
      target: { value: 'https://www.examplefund.org/grants/youth-arts-2026' },
    });
    fireEvent.click(screen.getByText('Save link'));

    await waitFor(() => expect(mockCreateOpportunity).toHaveBeenCalled(), { timeout: 4000 });

    const payload = mockCreateOpportunity.mock.calls[0][0];
    expect(payload.funder_name).toBe('examplefund.org');
    expect(payload.funder_name).not.toMatch(/Foundation/);
    expect(payload.title).not.toMatch(/Youth Arts/i);
  });

  it('writes no match score, because nothing has read the link', async () => {
    renderModal();

    fireEvent.change(screen.getByPlaceholderText(/https:\/\/grants.gov/i), {
      target: { value: 'https://grants.gov/opportunity/stem-grant' },
    });
    fireEvent.click(screen.getByText('Save link'));

    await waitFor(() => expect(mockUpsertApplication).toHaveBeenCalled(), { timeout: 4000 });

    const application = mockUpsertApplication.mock.calls[0][0];
    expect(application).toMatchObject({ grant_opportunity_id: 'grant-456', status: 'saved' });
    // A hardcoded 85 used to ride along on every single submission.
    expect(application).not.toHaveProperty('match_score');
  });

  it('handles URL import errors gracefully', async () => {
    // Mock a rejection to trigger the catch block in AddGrantModal
    mockCreateOpportunity.mockImplementationOnce(async () => {
      throw new Error('Database connection failed');
    });

    renderModal();

    const input = screen.getByPlaceholderText(/https:\/\/grants.gov/i);

    fireEvent.change(input, { target: { value: 'https://any-url.com' } });
    fireEvent.click(screen.getByText('Save link'));

    await waitFor(
      () => {
        const errorElement = screen.getByText(/Could not import from that URL/i);
        expect(errorElement).toBeInTheDocument();
      },
      { timeout: 4000 },
    );
  });

  /**
   * The PDF path hands the file up and writes NOTHING.
   *
   * It used to open `GrantRfpIntakeWizard`, which parsed the document here and
   * then showed read-only summary steps. That parse created the opportunity and
   * the application row while the scaffold, eligibility, requirements,
   * decisions and audit steps that the empty-state dropzone ran never ran at
   * all, so a grant added this way landed with an empty workspace. Both doors
   * now feed one intake, owned by `GrantIntakeDoor`; this modal only validates
   * the file and passes it on.
   */
  it('hands a dropped PDF to the shared intake and writes nothing itself', async () => {
    const onPdfPicked = vi.fn();
    renderModal({ onPdfPicked });

    const file = new File(['dummy content'], 'nofo-2024.pdf', { type: 'application/pdf' });
    fireEvent.drop(screen.getByTestId('grant-nofo-dropzone'), {
      dataTransfer: { files: [file] },
    });

    await waitFor(() => expect(onPdfPicked).toHaveBeenCalledWith(file));
    expect(mockCreateOpportunity).not.toHaveBeenCalled();
    expect(mockUpsertApplication).not.toHaveBeenCalled();
  });

  it('refuses a non-PDF at this door rather than passing it on', async () => {
    const onPdfPicked = vi.fn();
    renderModal({ onPdfPicked });

    fireEvent.drop(screen.getByTestId('grant-nofo-dropzone'), {
      dataTransfer: {
        files: [new File(['x'], 'budget.xlsx', { type: 'application/vnd.ms-excel' })],
      },
    });

    await waitFor(() => expect(screen.getByText('Please upload a PDF file.')).toBeInTheDocument());
    expect(onPdfPicked).not.toHaveBeenCalled();
  });

  it('refuses a PDF when no organization is selected, and says which is missing', async () => {
    const onPdfPicked = vi.fn();
    renderModal({ onPdfPicked, nonprofit: null });

    fireEvent.drop(screen.getByTestId('grant-nofo-dropzone'), {
      dataTransfer: { files: [new File(['x'], 'nofo.pdf', { type: 'application/pdf' })] },
    });

    await waitFor(() =>
      expect(
        screen.getByText('Select an organization before uploading a NOFO.'),
      ).toBeInTheDocument(),
    );
    expect(onPdfPicked).not.toHaveBeenCalled();
  });
});
