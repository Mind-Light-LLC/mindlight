import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const uploadNonprofitLogo = vi.hoisted(() => vi.fn());

vi.mock('@api', () => ({
  uploadNonprofitLogo: (...args: unknown[]) => uploadNonprofitLogo(...args),
}));

import { WorkspaceLogoField } from './WorkspaceLogoField';

describe('WorkspaceLogoField', () => {
  beforeEach(() => {
    uploadNonprofitLogo.mockReset();
  });

  afterEach(cleanup);

  it('shows Harbor Civic Arts built-in logo as Logo set and Replace', () => {
    const { container } = render(
      <WorkspaceLogoField
        nonprofit={{
          id: 'harbor-civic-arts-youth',
          name: 'Harbor Civic Arts & Youth Center',
          logo_url: null,
        }}
      />,
    );

    expect(screen.getByText('Logo set')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace' })).toBeEnabled();
    expect(container.querySelector('img')?.getAttribute('src')).toContain('data:image/svg+xml');
  });

  it('disables the upload button when canManage is false or org id is absent', () => {
    const { rerender } = render(
      <WorkspaceLogoField nonprofit={{ id: 'org-1', name: 'Bay Youth' }} canManage={false} />,
    );
    expect(screen.getByText('No logo added')).toBeInTheDocument();
    expect(
      screen.getByText(
        'PNG, JPG, or WebP. Large images compress automatically for your workspace, reports, and profile.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload logo' })).toBeDisabled();

    rerender(<WorkspaceLogoField nonprofit={{ name: 'Bay Youth' }} canManage />);
    expect(screen.getByRole('button', { name: 'Upload logo' })).toBeDisabled();
  });

  it('uploads a replacement logo, updates preview immediately, and calls onRefresh', async () => {
    uploadNonprofitLogo.mockResolvedValue({
      data: { logoUrl: 'https://cdn.example/new-logo.webp' },
      error: null,
    });
    const onRefresh = vi.fn();
    const { container } = render(
      <WorkspaceLogoField
        nonprofit={{ id: 'org-1', name: 'Bay Youth', logo_url: 'https://cdn.example/dead.png' }}
        onRefresh={onRefresh}
      />,
    );

    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    fireEvent.error(img!);
    expect(screen.getByText('Logo is not loading')).toBeInTheDocument();

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['bytes'], 'logo.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(uploadNonprofitLogo).toHaveBeenCalledWith({ nonprofitId: 'org-1', file });
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Logo set')).toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      'https://cdn.example/new-logo.webp',
    );
  });

  it('surfaces upload errors without calling onRefresh', async () => {
    uploadNonprofitLogo.mockResolvedValue({
      data: null,
      error: new Error('Logo exceeds size limit.'),
    });
    const onRefresh = vi.fn();
    const { container } = render(
      <WorkspaceLogoField nonprofit={{ id: 'org-1', name: 'Bay Youth' }} onRefresh={onRefresh} />,
    );

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['bytes'], 'logo.png', { type: 'image/png' })] },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('Logo exceeds size limit.');
    expect(onRefresh).not.toHaveBeenCalled();
  });
});
