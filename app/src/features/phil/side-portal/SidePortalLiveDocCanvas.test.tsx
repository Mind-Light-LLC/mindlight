import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidePortalLiveDocCanvas } from './SidePortalLiveDocCanvas';
import { DEFAULT_SIDE_PORTAL_DOC_STYLE } from './sidePortalDocStyle';

describe('SidePortalLiveDocCanvas', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders branded letterhead, editable body, embedded images, and remove button', () => {
    const onBodyChange = vi.fn();
    const onRemoveImage = vi.fn();

    render(
      <SidePortalLiveDocCanvas
        orgName="San Lorenzo Family Help Center"
        title="Program Sheet"
        body="Households served: 412"
        bodyLabel="Program sheet content"
        style={{ ...DEFAULT_SIDE_PORTAL_DOC_STYLE, matchedSourceName: '2025.pdf' }}
        images={[{ id: 'img-1', src: 'data:image/png;base64,AAA', alt: 'Pantry team' }]}
        citations={['Program Ledger']}
        isStreaming={false}
        onBodyChange={onBodyChange}
        onUploadLogo={vi.fn()}
        onDropImageFile={vi.fn()}
        onRemoveImage={onRemoveImage}
      />,
    );

    expect(screen.getByText('San Lorenzo Family Help Center')).toBeInTheDocument();
    expect(screen.getByTestId('side-portal-doc-image-img-1')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('side-portal-draft-body'), {
      target: { value: 'Updated summary' },
    });
    expect(onBodyChange).toHaveBeenCalledWith('Updated summary');

    fireEvent.click(screen.getByRole('button', { name: 'Remove Pantry team' }));
    expect(onRemoveImage).toHaveBeenCalledWith('img-1');
  });
});
