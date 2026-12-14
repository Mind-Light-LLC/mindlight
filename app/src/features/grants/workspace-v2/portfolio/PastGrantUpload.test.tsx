import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const uploadWorkspaceFile = vi.fn();
const extractPastGrant = vi.fn();
vi.mock('@api', () => ({
  uploadWorkspaceFile: (...args: unknown[]) => uploadWorkspaceFile(...args),
  grantKbApi: { extractPastGrant: (...args: unknown[]) => extractPastGrant(...args) },
}));

import PastGrantUpload from './PastGrantUpload';

function file(name: string) {
  return new File(['x'], name, { type: 'application/pdf' });
}

function pick(names: string[]) {
  const input = screen.getByTestId('past-grant-file-input') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: names.map(file), configurable: true });
  fireEvent.change(input);
}

describe('PastGrantUpload', () => {
  beforeEach(() => {
    uploadWorkspaceFile.mockReset();
    extractPastGrant.mockReset();
    uploadWorkspaceFile.mockResolvedValue({ data: { id: 'f1' }, error: null });
    extractPastGrant.mockResolvedValue({ data: { extracted: 4 }, error: null });
  });

  it('uploads every file in a multi-file pick, not just the first', async () => {
    render(<PastGrantUpload nonprofitId="np1" />);
    pick(['2024-cascade.pdf', '2023-meridian.pdf', '2022-northwater.pdf']);
    await waitFor(() => expect(uploadWorkspaceFile).toHaveBeenCalledTimes(3));
    expect(await screen.findByText('2023-meridian.pdf')).toBeInTheDocument();
  });

  it('files each upload as a past grant, never as a NOFO', async () => {
    render(<PastGrantUpload nonprofitId="np1" uploadedBy="u1" />);
    pick(['old.pdf']);
    await waitFor(() => expect(uploadWorkspaceFile).toHaveBeenCalled());
    const arg = uploadWorkspaceFile.mock.calls[0][0];
    expect(arg.source).toBe('past_grant');
    expect(arg.discipline).toBe('development');
    expect(arg.uploadedBy).toBe('u1');
  });

  it('reports WHICH file failed instead of failing the batch', async () => {
    uploadWorkspaceFile
      .mockResolvedValueOnce({ data: { id: 'f1' }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'File too large.' } });
    render(<PastGrantUpload nonprofitId="np1" />);
    pick(['good.pdf', 'huge.pdf']);
    await waitFor(() => expect(uploadWorkspaceFile).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('File too large.')).toBeInTheDocument();
    expect(screen.getByText(/1 failed and were not stored/i)).toBeInTheDocument();
  });

  it('READS every stored file, which is the half that fills the library', async () => {
    // Storing a PDF is not reading it. Without this call the upload succeeds and
    // the library stays empty, which is exactly the bug this wiring closes.
    uploadWorkspaceFile
      .mockResolvedValueOnce({ data: { id: 'file-a' }, error: null })
      .mockResolvedValueOnce({ data: { id: 'file-b' }, error: null });
    render(<PastGrantUpload nonprofitId="np1" />);
    pick(['a.pdf', 'b.pdf']);
    await waitFor(() => expect(extractPastGrant).toHaveBeenCalledTimes(2));
    expect(extractPastGrant.mock.calls[0][0]).toEqual({ fileId: 'file-a' });
    expect(extractPastGrant.mock.calls[1][0]).toEqual({ fileId: 'file-b' });
  });

  it('never extracts a file that failed to upload', async () => {
    uploadWorkspaceFile.mockResolvedValue({ data: null, error: { message: 'Too large.' } });
    render(<PastGrantUpload nonprofitId="np1" />);
    pick(['huge.pdf']);
    await waitFor(() => expect(uploadWorkspaceFile).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText(/1 failed/i)).toBeInTheDocument());
    expect(extractPastGrant).not.toHaveBeenCalled();
  });

  it('counts ANSWERS added, not files stored', async () => {
    extractPastGrant.mockResolvedValue({ data: { extracted: 6 }, error: null });
    render(<PastGrantUpload nonprofitId="np1" />);
    pick(['a.pdf', 'b.pdf']);
    expect(await screen.findByText(/12 answers added to your library/i)).toBeInTheDocument();
  });

  it('a failed extraction does not become a failed upload', async () => {
    // The document IS stored. Calling that a failed upload sends the user
    // re-uploading a file that is already there.
    extractPastGrant.mockResolvedValue({ data: null, error: { message: 'model timed out.' } });
    render(<PastGrantUpload nonprofitId="np1" />);
    pick(['old.pdf']);
    expect(await screen.findByText(/stored, but model timed out/i)).toBeInTheDocument();
    expect(screen.queryByText(/failed and were not stored/i)).not.toBeInTheDocument();
  });

  it('does not claim the library grew when nothing was extracted', async () => {
    extractPastGrant.mockResolvedValue({ data: { extracted: 0 }, error: null });
    render(<PastGrantUpload nonprofitId="np1" />);
    pick(['scan.pdf']);
    expect(await screen.findByText(/library below is unchanged/i)).toBeInTheDocument();
  });

  it('refetches the library only when answers actually landed', async () => {
    const onUploaded = vi.fn();
    render(<PastGrantUpload nonprofitId="np1" onUploaded={onUploaded} />);
    pick(['a.pdf', 'b.pdf']);
    await waitFor(() => expect(extractPastGrant).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1));
  });

  it('does not refetch when every file stored but none could be read', async () => {
    const onUploaded = vi.fn();
    extractPastGrant.mockResolvedValue({ data: { extracted: 0 }, error: null });
    render(<PastGrantUpload nonprofitId="np1" onUploaded={onUploaded} />);
    pick(['scan.pdf']);
    await waitFor(() => expect(extractPastGrant).toHaveBeenCalled());
    expect(onUploaded).not.toHaveBeenCalled();
  });

  it('allows up to 30 past grant files per batch and caps larger picks at 30', async () => {
    render(<PastGrantUpload nonprofitId="np1" />);
    expect(screen.getByText(/up to 30\./i)).toBeInTheDocument();
    const thirtyFive = Array.from({ length: 35 }, (_, idx) => `grant-${idx + 1}.pdf`);
    pick(thirtyFive);
    await waitFor(() => expect(uploadWorkspaceFile).toHaveBeenCalledTimes(30));
  });
});
