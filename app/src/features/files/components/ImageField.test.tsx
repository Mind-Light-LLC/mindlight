import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const uploadMock = vi.fn();
const listMock = vi.fn();

vi.mock('@api', () => ({
  uploadWorkspaceFile: (...args: unknown[]) => uploadMock(...args),
  listImageLibrary: (...args: unknown[]) => listMock(...args),
  isPublicMediaDoor: (source: string) =>
    ['event_header', 'event_asset', 'program_cover', 'org_logo', 'profile_background'].includes(
      source,
    ),
}));

// The receipt door (DR-007), mocked at the module boundary: the guard takes it
// as an option and this test mocks the guard, so nothing here reaches it.
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ error: vi.fn(), info: vi.fn() }),
}));

vi.mock('@lib/uploadGuard', () => ({
  validateImageFile: (file: File) =>
    file.type.startsWith('image/')
      ? { valid: true, reason: null }
      : { valid: false, reason: 'That file is not an image we can use.' },
}));

import { ImageField } from './ImageField';

function renderField(overrides: Partial<React.ComponentProps<typeof ImageField>> = {}) {
  const onChange = vi.fn();
  const utils = render(
    <ImageField
      nonprofitId="org-1"
      value={null}
      onChange={onChange}
      source="program_cover"
      discipline="programs"
      {...overrides}
    />,
  );
  return { ...utils, onChange };
}

function selectFile(file: File) {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

beforeEach(() => {
  uploadMock.mockReset();
  listMock.mockReset();
  listMock.mockResolvedValue({ data: [], error: null });
  uploadMock.mockResolvedValue({
    data: { id: 'f1', storagePath: 'org-1/media/x_y.png', publicUrl: 'https://cdn/y.png' },
    error: null,
  });
});

describe('ImageField', () => {
  it('uploads through the declared door and reports the stored URL', async () => {
    const { onChange } = renderField();
    selectFile(new File(['x'], 'cover.png', { type: 'image/png' }));

    await waitFor(() => expect(onChange).toHaveBeenCalledWith('https://cdn/y.png'));
    expect(uploadMock).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'org-1',
        source: 'program_cover',
        discipline: 'programs',
      }),
    );
  });

  it('never builds a path or picks a bucket itself', () => {
    // The whole point of the control: the call carries a door, and nothing else
    // about where the bytes land. Three shipped bugs came from call sites
    // choosing that themselves.
    renderField();
    selectFile(new File(['x'], 'cover.png', { type: 'image/png' }));
    const call = uploadMock.mock.calls[0]?.[0] ?? {};
    expect(call).not.toHaveProperty('path');
    expect(call).not.toHaveProperty('bucket');
    expect(call).not.toHaveProperty('storagePath');
  });

  it('refuses a non-image before reaching storage', async () => {
    const { onChange } = renderField();
    selectFile(new File(['x'], 'notes.pdf', { type: 'application/pdf' }));

    await screen.findByText('That file is not an image we can use.');
    expect(uploadMock).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('surfaces an upload failure in place instead of failing silently', async () => {
    uploadMock.mockResolvedValue({ data: null, error: { message: 'Upload failed. Try again.' } });
    const { onChange } = renderField();
    selectFile(new File(['x'], 'cover.png', { type: 'image/png' }));

    await screen.findByText('Upload failed. Try again.');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('clears back to null so the caller can persist the removal', () => {
    const { onChange } = renderField({ value: 'https://cdn/existing.png' });
    fireEvent.click(screen.getByLabelText('Remove this image'));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('offers saved images only once there is an org to scope them to', () => {
    renderField({ nonprofitId: null });
    expect(screen.queryByText('or choose a saved image')).toBeNull();
    expect(screen.getByText(/Use your own photo/)).toBeTruthy();
  });
});
