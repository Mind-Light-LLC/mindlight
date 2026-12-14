import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import NofoUploadBar from './NofoUploadBar';

describe('NofoUploadBar', () => {
  it('accepts .pdf, .docx, and .doc files in its file picker and forwards dropped files', () => {
    const onFiles = vi.fn();
    const { container } = render(
      <NofoUploadBar
        status="idle"
        error={null}
        document={null}
        isBusy={false}
        onFiles={onFiles}
        onClearDocument={vi.fn()}
      />,
    );

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.getAttribute('accept')).toContain('.pdf');
    expect(input.getAttribute('accept')).toContain('.docx');
    expect(input.getAttribute('accept')).toContain('.doc');

    const docxFile = new File(['solicitation'], 'County_RFP.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    fireEvent.change(input, { target: { files: [docxFile] } });
    expect(onFiles).toHaveBeenCalledTimes(1);
  });
});
