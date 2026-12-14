import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const hookState: {
  submissions: Array<Record<string, unknown>>;
  loading: boolean;
  refetch: ReturnType<typeof vi.fn>;
  record: ReturnType<typeof vi.fn>;
  saving: boolean;
} = {
  submissions: [],
  loading: false,
  refetch: vi.fn(),
  record: vi.fn(),
  saving: false,
};

vi.mock('../../hooks/useGrantSubmissions', () => ({
  useGrantSubmissions: () => ({
    submissions: hookState.submissions,
    loading: hookState.loading,
    error: null,
    refetch: hookState.refetch,
    record: hookState.record,
    saving: hookState.saving,
  }),
}));

const { mockSubmitRpc, recordEvent } = vi.hoisted(() => ({
  mockSubmitRpc: vi.fn(),
  recordEvent: vi.fn(),
}));

vi.mock('@api', () => ({
  submitGrantApplicationRpc: (input: Record<string, unknown>) => mockSubmitRpc(input),
  grantAuditEventsApi: {
    recordEvent: (...args: unknown[]) => recordEvent(...args),
  },
}));

import SubmissionRecord from './SubmissionRecord';

beforeEach(() => {
  hookState.submissions = [];
  hookState.loading = false;
  hookState.saving = false;
  hookState.refetch = vi.fn();
  hookState.record = vi.fn();
  mockSubmitRpc.mockReset();
  mockSubmitRpc.mockResolvedValue({
    data: {
      application: { id: 'app1', nonprofit_id: 'org1', status: 'submitted' },
      submission: {
        id: 's1',
        applicationId: 'app1',
        method: 'email',
        submittedAt: '2026-12-01T00:00:00Z',
        confirmationNumber: 'C-1',
        packageHash: 'abcd1234',
        actorId: 'u1',
        orderIndex: 0,
        createdAt: '2026-12-01T00:00:00Z',
      },
      milestone: null,
    },
    error: null,
  });
  recordEvent.mockReset();
  recordEvent.mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('SubmissionRecord', () => {
  it('renders the honest empty state before any submission', () => {
    render(<SubmissionRecord applicationId="app1" nonprofitId="org1" />);
    expect(screen.getByText('No submission recorded yet.')).toBeInTheDocument();
  });

  it('renders the record form controls with the auto-captured hash', () => {
    render(<SubmissionRecord applicationId="app1" nonprofitId="org1" questionAnswers={{ a: 1 }} />);
    expect(screen.getByLabelText('Submission method')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirmation number')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm submission/i })).toBeInTheDocument();
  });

  it('disables the form without an organization context', () => {
    render(<SubmissionRecord applicationId="app1" nonprofitId={null} />);
    expect(screen.getByText(/Cannot record without an organization context/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirm submission/i })).not.toBeInTheDocument();
  });

  it('submits through submitGrantApplicationRpc, refreshes history, and emits an export audit event', async () => {
    const onSubmitted = vi.fn();
    render(
      <SubmissionRecord
        applicationId="app1"
        nonprofitId="org1"
        questionAnswers={{ a: 1 }}
        onSubmitted={onSubmitted}
      />,
    );
    fireEvent.click(screen.getByLabelText('Submission method'));
    fireEvent.click(screen.getByText('Email'));
    fireEvent.change(screen.getByLabelText('Confirmation number'), { target: { value: 'C-1' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm submission/i }));

    await waitFor(() => expect(mockSubmitRpc).toHaveBeenCalled());
    const rpcArg = mockSubmitRpc.mock.calls[0][0] as Record<string, unknown>;
    expect(rpcArg.nonprofitId).toBe('org1');
    expect(rpcArg.applicationId).toBe('app1');
    expect(rpcArg.method).toBe('email');
    expect(rpcArg.confirmationNumber).toBe('C-1');
    expect(typeof rpcArg.packageHash).toBe('string');
    expect((rpcArg.packageHash as string).length).toBeGreaterThan(0);

    expect(hookState.refetch).toHaveBeenCalled();
    expect(onSubmitted).toHaveBeenCalled();

    await waitFor(() => expect(recordEvent).toHaveBeenCalled());
    const emitArg = recordEvent.mock.calls[0][0] as Record<string, unknown>;
    expect(emitArg.event_type).toBe('export');
    expect(emitArg.application_id).toBe('app1');
    expect(emitArg.nonprofit_id).toBe('org1');
  });

  it('surfaces server-side approver gate refusal without emitting fake audit events', async () => {
    mockSubmitRpc.mockResolvedValueOnce({
      data: null,
      error: {
        message: 'Named human approval in Review and Approval is required before submitting.',
      },
    });

    render(<SubmissionRecord applicationId="app1" nonprofitId="org1" />);
    fireEvent.click(screen.getByRole('button', { name: /Confirm submission/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Named human approval/i);
    expect(recordEvent).not.toHaveBeenCalled();
  });

  it('renders the submission history', () => {
    hookState.submissions = [
      {
        id: 's1',
        applicationId: 'app1',
        method: 'portal',
        submittedAt: '2026-07-04T00:00:00Z',
        confirmationNumber: 'CONF-9',
        packageHash: 'abcd1234',
        actorId: 'u1',
        orderIndex: 0,
        createdAt: '2026-07-04T00:00:01Z',
      },
    ];
    render(<SubmissionRecord applicationId="app1" nonprofitId="org1" />);
    const historyItem = screen.getByText(/Confirmation CONF-9/).closest('li');
    expect(historyItem).not.toBeNull();
    expect(historyItem).toHaveTextContent('Funder portal');
    expect(historyItem).toHaveTextContent('abcd1234');
  });

  it('swallows a thrown audit emit and keeps the record (warn-and-continue)', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    recordEvent.mockRejectedValue(new Error('emit boom'));
    render(<SubmissionRecord applicationId="app1" nonprofitId="org1" />);
    fireEvent.click(screen.getByRole('button', { name: /Confirm submission/i }));
    await waitFor(() => expect(mockSubmitRpc).toHaveBeenCalled());
    await waitFor(() => expect(warnSpy).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    warnSpy.mockRestore();
  });

  it('blocks rapid synchronous double-clicks before state flushes so submit and audit fire once', async () => {
    let resolveRpc: () => void = () => {};
    mockSubmitRpc.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRpc = () =>
          resolve({
            data: {
              application: { id: 'app1', nonprofit_id: 'org1', status: 'submitted' },
              submission: {
                id: 's1',
                applicationId: 'app1',
                method: 'grants_gov',
                submittedAt: '2026-12-01T00:00:00Z',
                confirmationNumber: null,
                packageHash: 'abcd1234',
                actorId: 'u1',
                orderIndex: 0,
                createdAt: '2026-12-01T00:00:00Z',
              },
              milestone: null,
            },
            error: null,
          });
      }),
    );

    render(<SubmissionRecord applicationId="app1" nonprofitId="org1" questionAnswers={{ a: 1 }} />);

    const submitButton = screen.getByRole('button', { name: /Confirm submission/i });
    fireEvent.click(submitButton);
    fireEvent.click(submitButton);
    fireEvent.submit(submitButton.closest('form') as HTMLFormElement);

    expect(mockSubmitRpc).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole('button', { name: /Recording/i })).toBeDisabled());

    resolveRpc();
    await waitFor(() => expect(recordEvent).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Confirm submission/i })).toBeEnabled(),
    );
    expect(mockSubmitRpc).toHaveBeenCalledTimes(1);
  });

  it('keeps the button disabled while the audit emit is pending and records only once', async () => {
    let resolveEmit: () => void = () => {};
    recordEvent.mockReturnValueOnce(
      new Promise<{ error: null }>((resolve) => {
        resolveEmit = () => resolve({ error: null });
      }),
    );
    render(<SubmissionRecord applicationId="app1" nonprofitId="org1" questionAnswers={{ a: 1 }} />);

    fireEvent.click(screen.getByRole('button', { name: /Confirm submission/i }));

    await waitFor(() => expect(mockSubmitRpc).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(recordEvent).toHaveBeenCalledTimes(1));

    const recordingButton = screen.getByRole('button', { name: /Recording/i });
    expect(recordingButton).toBeDisabled();

    fireEvent.click(recordingButton);
    fireEvent.submit(recordingButton.closest('form') as HTMLFormElement);
    expect(mockSubmitRpc).toHaveBeenCalledTimes(1);
    expect(recordEvent).toHaveBeenCalledTimes(1);

    resolveEmit();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Confirm submission/i })).toBeEnabled(),
    );
    expect(mockSubmitRpc).toHaveBeenCalledTimes(1);
    expect(recordEvent).toHaveBeenCalledTimes(1);
  });

  it('re-arms the form after a failed audit emit and after a rejected submit RPC', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mockSubmitRpc.mockRejectedValueOnce(new Error('rpc boom'));

    render(<SubmissionRecord applicationId="app1" nonprofitId="org1" questionAnswers={{ a: 1 }} />);

    fireEvent.click(screen.getByRole('button', { name: /Confirm submission/i }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('rpc boom'));
    expect(recordEvent).not.toHaveBeenCalled();

    const retryButton = await screen.findByRole('button', { name: /Confirm submission/i });
    expect(retryButton).toBeEnabled();

    recordEvent.mockRejectedValueOnce(new Error('emit boom'));
    fireEvent.click(retryButton);
    await waitFor(() => expect(mockSubmitRpc).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(recordEvent).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(warnSpy).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Confirm submission/i })).toBeEnabled(),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    warnSpy.mockRestore();
  });
});
