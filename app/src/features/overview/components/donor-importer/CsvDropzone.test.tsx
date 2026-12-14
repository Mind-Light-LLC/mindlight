import React, { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CsvDropzone, DONOR_SHEET_ACCEPT } from './CsvDropzone';

describe('CsvDropzone', () => {
  it('exposes CSV and Excel accept types on the hidden file input and triggers onBrowse on click', () => {
    const fileInputRef = createRef<HTMLInputElement>();
    const onBrowse = vi.fn();
    const onFileSelect = vi.fn();

    const { container } = render(
      <CsvDropzone
        parsing={false}
        fileInputRef={fileInputRef}
        onBrowse={onBrowse}
        onFileSelect={onFileSelect}
      />,
    );

    expect(screen.getByText('Drop CSV file here')).toBeInTheDocument();
    expect(screen.getByText('or click to browse from computer')).toBeInTheDocument();

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.getAttribute('accept')).toBe(DONOR_SHEET_ACCEPT);
    expect(DONOR_SHEET_ACCEPT).toContain('.csv');
    expect(DONOR_SHEET_ACCEPT).toContain('.xlsx');
    expect(DONOR_SHEET_ACCEPT).toContain('.xls');

    const dropzone = container.firstElementChild as HTMLElement;
    fireEvent.mouseEnter(dropzone);
    expect(dropzone.style.borderColor).toBeTruthy();
    fireEvent.mouseLeave(dropzone);
    expect(dropzone.style.borderColor).toBeTruthy();

    fireEvent.click(dropzone);
    expect(onBrowse).toHaveBeenCalledTimes(1);
  });

  it('forwards .csv and .xlsx selections from the file input and dropped files via onFileDrop', () => {
    const fileInputRef = createRef<HTMLInputElement>();
    const onFileSelect = vi.fn();
    const onFileDrop = vi.fn();

    const { container } = render(
      <CsvDropzone
        parsing={false}
        fileInputRef={fileInputRef}
        onBrowse={vi.fn()}
        onFileSelect={onFileSelect}
        onFileDrop={onFileDrop}
      />,
    );

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const csvFile = new File(['Name,Amount\nAda,100'], 'donors.csv', { type: 'text/csv' });
    fireEvent.change(input, { target: { files: [csvFile] } });
    expect(onFileSelect).toHaveBeenCalledTimes(1);

    const dropzone = container.firstElementChild as HTMLElement;
    const dragOverEvent = new Event('dragover', { bubbles: true, cancelable: true });
    dropzone.dispatchEvent(dragOverEvent);
    expect(dragOverEvent.defaultPrevented).toBe(true);

    const xlsxFile = new File(['PK'], 'QuickBooks_Donors.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.drop(dropzone, { dataTransfer: { files: [xlsxFile] } });
    expect(onFileDrop).toHaveBeenCalledTimes(1);
    expect(onFileDrop).toHaveBeenCalledWith(xlsxFile);

    const xlsFile = new File(['xls'], 'Legacy_Donors.xls', {
      type: 'application/vnd.ms-excel',
    });
    fireEvent.drop(dropzone, { dataTransfer: { files: [xlsFile] } });
    expect(onFileDrop).toHaveBeenCalledTimes(2);
    expect(onFileDrop).toHaveBeenLastCalledWith(xlsFile);

    fireEvent.drop(dropzone, { dataTransfer: { files: [] } });
    expect(onFileDrop).toHaveBeenCalledTimes(2);
  });

  it('renders the analyzing spinner state while parsing and ignores drops when onFileDrop is omitted', () => {
    const fileInputRef = createRef<HTMLInputElement>();
    const { container } = render(
      <CsvDropzone
        parsing={true}
        fileInputRef={fileInputRef}
        onBrowse={vi.fn()}
        onFileSelect={vi.fn()}
      />,
    );

    expect(screen.getByText('Analyzing File...')).toBeInTheDocument();
    expect(screen.queryByText('Drop CSV file here')).not.toBeInTheDocument();

    const dropzone = container.firstElementChild as HTMLElement;
    const csvFile = new File(['a,b'], 'donors.csv', { type: 'text/csv' });
    expect(() => fireEvent.drop(dropzone, { dataTransfer: { files: [csvFile] } })).not.toThrow();
  });
});
