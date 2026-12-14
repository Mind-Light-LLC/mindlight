import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const listMock = vi.fn();
const uploadMock = vi.fn();

vi.mock('@api', () => ({
  listImageLibrary: (...args: unknown[]) => listMock(...args),
  uploadWorkspaceFile: (...args: unknown[]) => uploadMock(...args),
}));

import { ImageLibraryPicker } from './ImageLibraryPicker';

function libImage(overrides: Record<string, unknown> = {}) {
  return {
    id: 'img-1',
    title: 'Gala cover',
    url: 'https://cdn/a.webp',
    storedUrl: 'https://cdn/a.webp',
    storageBucket: 'nonprofit-public-media',
    publiclyUsable: true,
    mimeType: 'image/webp',
    createdAt: '2026-08-17T00:00:00Z',
    ...overrides,
  };
}

function renderPicker(overrides: Partial<React.ComponentProps<typeof ImageLibraryPicker>> = {}) {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  const utils = render(
    <ImageLibraryPicker
      nonprofitId="org-1"
      uploadSource="event_header"
      uploadDiscipline="events"
      onSelect={onSelect}
      onClose={onClose}
      {...overrides}
    />,
  );
  return { ...utils, onSelect, onClose };
}

beforeEach(() => {
  listMock.mockReset();
  uploadMock.mockReset();
  listMock.mockResolvedValue({ data: [libImage()], error: null });
});

describe('ImageLibraryPicker', () => {
  it('lists the saved images and hands back the picked one', async () => {
    const { onSelect } = renderPicker();
    const tile = await screen.findByTitle('Gala cover');
    fireEvent.click(tile);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'img-1' }));
  });

  it('requirePublic hides private-bucket images and says how many', async () => {
    listMock.mockResolvedValue({
      data: [
        libImage(),
        libImage({
          id: 'img-2',
          title: 'Receipt',
          storageBucket: 'nonprofit-assets',
          publiclyUsable: false,
        }),
      ],
      error: null,
    });
    renderPicker({ requirePublic: true });
    await screen.findByTitle('Gala cover');
    expect(screen.queryByTitle('Receipt')).toBeNull();
    expect(screen.getByText(/1 image .*can't\s*be used here/s)).toBeTruthy();
  });

  it('uploads through the declared door and selects the fresh image', async () => {
    uploadMock.mockResolvedValue({
      data: { id: 'new-1', storagePath: 'org-1/media/x_y.png', publicUrl: 'https://cdn/new.png' },
      error: null,
    });
    const { onSelect } = renderPicker();
    await screen.findByTitle('Gala cover');

    const file = new File(['x'], 'fresh.png', { type: 'image/png' });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(onSelect).toHaveBeenCalled());
    expect(uploadMock).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'org-1',
        source: 'event_header',
        discipline: 'events',
      }),
    );
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ storedUrl: 'https://cdn/new.png', publiclyUsable: true }),
    );
  });

  it('shows the upload failure instead of selecting anything', async () => {
    uploadMock.mockResolvedValue({
      data: null,
      error: { message: 'Only images can be used as event artwork.' },
    });
    const { onSelect } = renderPicker();
    await screen.findByTitle('Gala cover');

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'notes.pdf', { type: 'application/pdf' })] },
    });

    await screen.findByText('Only images can be used as event artwork.');
    expect(onSelect).not.toHaveBeenCalled();
  });
});
