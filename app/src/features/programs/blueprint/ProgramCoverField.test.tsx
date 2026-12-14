import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const uploadWorkspaceFile = vi.fn();
vi.mock('@api', () => ({
  uploadWorkspaceFile: (...args: unknown[]) => uploadWorkspaceFile(...args),
}));

const validateImageFile = vi.fn();
// The receipt door (DR-007), mocked at the module boundary: the guard takes it
// as an option and this test mocks the guard, so nothing here reaches it.
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ error: vi.fn(), info: vi.fn() }),
}));

vi.mock('@lib/uploadGuard', () => ({
  validateImageFile: (...args: unknown[]) => validateImageFile(...args),
}));

const { ProgramCoverField } = await import('./ProgramCoverField');
const { GRAIN_COVERS } = await import('@features/creation-studio');

/**
 * The cover uploader existed in `ProgramWizard`, which is mounted nowhere, so
 * no program created through the Blueprint sheet has ever had a cover. These
 * pin the parts that were easy to get wrong when moving it: the guard runs
 * before the upload, a failure is reported in place rather than swallowed, and
 * the URL only reaches the draft on success.
 *
 * Since the control moved onto the shared `CoverField` these also pin the new
 * half: picking generated art writes a real gradient to `color`, which is what
 * makes the card render the same cover the composer showed.
 */
const props = {
  coverImageUrl: null,
  category: 'education',
  color: null,
  name: 'Mentoring',
  nonprofitId: 'org-1',
  accent: '#059669',
};

beforeEach(() => {
  uploadWorkspaceFile.mockReset();
  validateImageFile.mockReset();
  validateImageFile.mockReturnValue({ valid: true, reason: null });
});

const pick = (file: File) => {
  const input = screen.getByLabelText('Cover upload') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
};

describe('ProgramCoverField', () => {
  it('uploads a valid image and hands the URL back', async () => {
    uploadWorkspaceFile.mockResolvedValue({
      data: {
        id: 'f1',
        storagePath: 'org-1/media/x_c.png',
        publicUrl: 'https://cdn.example/c.webp',
      },
      error: null,
    });
    const onChange = vi.fn();
    render(<ProgramCoverField {...props} onChange={onChange} />);

    pick(new File(['x'], 'c.png', { type: 'image/png' }));

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith({
        cover_image_url: 'https://cdn.example/c.webp',
        color: null,
      }),
    );
    expect(uploadWorkspaceFile).toHaveBeenCalledTimes(1);
    // The call names a DOOR and nothing about where the bytes land. The path
    // (org id first, which is what the storage policy reads) and the bucket
    // (public, because the cover renders unsigned on the anonymous profile
    // rail) both belong to the contract now. This assertion used to encode the
    // path itself, and for a while it encoded the BROKEN order, which is a good
    // part of why that defect survived.
    expect(uploadWorkspaceFile.mock.calls[0][0]).toMatchObject({
      nonprofitId: 'org-1',
      source: 'program_cover',
    });
  });

  it('refuses to upload with no organization, rather than earning an RLS error', async () => {
    const onChange = vi.fn();
    render(<ProgramCoverField {...props} nonprofitId={undefined} onChange={onChange} />);

    pick(new File(['x'], 'c.png', { type: 'image/png' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Pick an organization before adding a photo.',
    );
    expect(uploadWorkspaceFile).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('refuses a file the guard rejects, and never reaches storage', async () => {
    validateImageFile.mockReturnValue({ valid: false, reason: 'That file is too large.' });
    const onChange = vi.fn();
    render(<ProgramCoverField {...props} onChange={onChange} />);

    pick(new File(['x'], 'huge.png', { type: 'image/png' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('That file is too large.');
    expect(uploadWorkspaceFile).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('says so when the upload fails, and leaves the draft alone', async () => {
    uploadWorkspaceFile.mockResolvedValue({
      data: null,
      error: { message: 'Storage is unreachable' },
    });
    const onChange = vi.fn();
    render(<ProgramCoverField {...props} onChange={onChange} />);

    pick(new File(['x'], 'c.png', { type: 'image/png' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Storage is unreachable');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('clears the cover, and offers clear only when there is one', () => {
    const onChange = vi.fn();
    const { rerender } = render(<ProgramCoverField {...props} onChange={onChange} />);
    expect(screen.queryByRole('button', { name: /clear/i })).not.toBeInTheDocument();

    rerender(
      <ProgramCoverField
        {...props}
        coverImageUrl="https://cdn.example/c.webp"
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /clear/i }));
    expect(onChange).toHaveBeenCalledWith({ cover_image_url: null, color: null });
  });

  it('offers generated cover art, and writes the chosen gradient to color', () => {
    const onChange = vi.fn();
    render(<ProgramCoverField {...props} onChange={onChange} />);

    const prism = GRAIN_COVERS[0];
    fireEvent.click(screen.getByRole('button', { name: prism.label }));

    expect(onChange).toHaveBeenCalledWith({ cover_image_url: null, color: prism.background });
    // A gradient, not a hex: programVisualIdentity only passes gradients through
    // verbatim, which is what makes the card match the composer.
    expect(prism.background).toMatch(/^radial-gradient\(/);
  });

  it('clicking the chosen art again clears it', () => {
    const onChange = vi.fn();
    const prism = GRAIN_COVERS[0];
    render(<ProgramCoverField {...props} color={prism.background} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: prism.label }));
    expect(onChange).toHaveBeenCalledWith({ cover_image_url: null, color: null });
  });

  it('marks the chosen art as pressed so the rail shows the selection', () => {
    const prism = GRAIN_COVERS[0];
    render(<ProgramCoverField {...props} color={prism.background} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: prism.label })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
