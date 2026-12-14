import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProgramArtifactsPanel } from './ProgramArtifactsPanel';

const mocks = vi.hoisted(() => ({
  createFromSpine: vi.fn().mockResolvedValue(undefined),
  updateArtifact: vi.fn().mockResolvedValue(undefined),
  execute: vi.fn().mockResolvedValue({ ok: true }),
  addArtifactComment: vi.fn().mockResolvedValue({ data: {}, error: null }),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: mocks.toastSuccess,
    error: mocks.toastError,
    info: vi.fn(),
    warning: vi.fn(),
  }),
}));

vi.mock('@api', () => ({
  assistantActions: {
    execute: (...args: unknown[]) => mocks.execute(...args),
  },
  programsApi: {
    addArtifactComment: (...args: unknown[]) => mocks.addArtifactComment(...args),
  },
}));

vi.mock('./useProgramArtifacts', () => ({
  useProgramArtifacts: () => ({
    artifacts: [
      {
        id: 'art-1',
        title: 'Spring Impact Brief',
        artifact_type: 'impact_brief',
        lifecycle_state: 'draft',
        stale: false,
        content: {
          sections: [{ id: 's-1', heading: 'Summary', bodyMarkdown: 'Initial text' }],
        },
      },
      {
        id: 'art-2',
        title: 'Public Program Page',
        artifact_type: 'program_page',
        lifecycle_state: 'approved',
        stale: true,
        content: { sections: [] },
      },
    ],
    loading: false,
    error: null,
    createFromSpine: mocks.createFromSpine,
    updateArtifact: mocks.updateArtifact,
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ProgramArtifactsPanel', () => {
  it('renders artifacts, edits sections, adds comments, and routes publish via assistantActions', async () => {
    render(
      <ProgramArtifactsPanel
        nonprofitId="np-1"
        program={{ id: 'prog-1', name: 'Harbor Youth' }}
        userId="user-1"
      />,
    );

    expect(screen.getByText('Spring Impact Brief')).toBeInTheDocument();
    fireEvent.blur(screen.getByLabelText('Summary'), { target: { value: 'Updated narrative' } });
    await waitFor(() =>
      expect(mocks.updateArtifact).toHaveBeenCalledWith('art-1', {
        content: {
          sections: [{ id: 's-1', heading: 'Summary', bodyMarkdown: 'Updated narrative' }],
        },
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: /Submit for review/i }));
    await waitFor(() =>
      expect(mocks.updateArtifact).toHaveBeenCalledWith('art-1', { lifecycle_state: 'in_review' }),
    );

    fireEvent.change(screen.getByLabelText('Team comment'), { target: { value: 'Ready to send' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add comment' }));
    await waitFor(() =>
      expect(mocks.addArtifactComment).toHaveBeenCalledWith(
        'np-1',
        'art-1',
        'Ready to send',
        'user-1',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: /Needs update/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Publish$/i }));
    await waitFor(() =>
      expect(mocks.execute).toHaveBeenCalledWith(
        'program-artifact-publish',
        expect.objectContaining({ artifactId: 'art-2', visibility: 'public', skipApproval: true }),
        'np-1',
        {},
        { allowUnsafePayloadKeys: true },
      ),
    );
  });
});
