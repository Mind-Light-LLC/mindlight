// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const resolveNonprofitAssetUrlMock = vi.fn();
const uploadMock = vi.fn();
const updateMock = vi.fn();
const alertDialogMock = vi.fn();

vi.mock('@api', () => ({
  resolveNonprofitAssetUrl: (href: string | null) => resolveNonprofitAssetUrlMock(href),
}));

vi.mock('@api/client', () => ({
  api: {
    upload: (...args: unknown[]) => uploadMock(...args),
    update: (...args: unknown[]) => updateMock(...args),
  },
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ refreshWorkspace: vi.fn() }),
}));

vi.mock('@components/ui/AlertDialog', () => ({
  useAlertDialog: () => alertDialogMock,
}));

import { ComplianceDocsSection } from './ComplianceDocsSection';

interface MockTab {
  opener: unknown;
  close: ReturnType<typeof vi.fn>;
  location: { replace: ReturnType<typeof vi.fn> };
}

function makeMockTab(): MockTab {
  return {
    opener: window,
    close: vi.fn(),
    location: { replace: vi.fn() },
  };
}

describe('ComplianceDocsSection', () => {
  beforeEach(() => {
    resolveNonprofitAssetUrlMock.mockReset();
    uploadMock.mockReset();
    updateMock.mockReset();
    alertDialogMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('nulls tab.opener before navigating to a signed https compliance document', async () => {
    const tab = makeMockTab();
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    let openerAtNavigate: unknown = 'not-called';
    tab.location.replace.mockImplementation(() => {
      openerAtNavigate = tab.opener;
    });
    resolveNonprofitAssetUrlMock.mockResolvedValue('https://cdn.example/signed/501c3.pdf?token=1');

    render(
      <ComplianceDocsSection
        nonprofit={{
          id: 'np-1',
          compliance_501c3_url:
            'https://cdn.example/storage/v1/object/public/nonprofit-assets/np-1/501c3.pdf',
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'View' }));

    expect(openSpy).toHaveBeenCalledWith('about:blank', '_blank');
    await waitFor(() =>
      expect(tab.location.replace).toHaveBeenCalledWith(
        'https://cdn.example/signed/501c3.pdf?token=1',
      ),
    );
    expect(openerAtNavigate).toBeNull();
    expect(tab.opener).toBeNull();
    expect(tab.close).not.toHaveBeenCalled();
  });

  it('opens fallback window with noopener,noreferrer when initial popup handle is null', async () => {
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    resolveNonprofitAssetUrlMock.mockResolvedValue('https://cdn.example/signed/fein.pdf');

    render(
      <ComplianceDocsSection
        nonprofit={{
          id: 'np-1',
          compliance_fein_url: 'np-1/compliance/fein_1',
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'View' }));

    await waitFor(() =>
      expect(openSpy).toHaveBeenLastCalledWith(
        'https://cdn.example/signed/fein.pdf',
        '_blank',
        'noopener,noreferrer',
      ),
    );
  });

  it.each([
    'javascript:alert(document.domain)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    '//attacker.example/phish',
  ])('closes the blank tab and refuses to navigate for unsafe target %s', async (unsafeHref) => {
    const tab = makeMockTab();
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    resolveNonprofitAssetUrlMock.mockResolvedValue(null);

    render(
      <ComplianceDocsSection
        nonprofit={{
          id: 'np-1',
          compliance_990_url: unsafeHref,
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'View' }));

    await waitFor(() => expect(tab.close).toHaveBeenCalledTimes(1));
    expect(tab.location.replace).not.toHaveBeenCalled();
    expect(openSpy).toHaveBeenCalledTimes(1);
    cleanup();
  });

  it('closes the blank tab when asset URL resolution rejects', async () => {
    const tab = makeMockTab();
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    resolveNonprofitAssetUrlMock.mockRejectedValue(new Error('network failure'));

    render(
      <ComplianceDocsSection
        nonprofit={{
          id: 'np-1',
          compliance_articles_url: 'np-1/compliance/articles_1',
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'View' }));

    await waitFor(() => expect(tab.close).toHaveBeenCalledTimes(1));
    expect(tab.location.replace).not.toHaveBeenCalled();
  });

  it('accepts .docx and .doc alongside .pdf and images, and uploads .docx bylaws cleanly', async () => {
    uploadMock.mockResolvedValue({
      url: 'https://cdn.example/nonprofit-assets/np-1/compliance/articles_1',
      error: null,
    });
    updateMock.mockResolvedValue({ error: null });

    const { container } = render(<ComplianceDocsSection nonprofit={{ id: 'np-1' }} />);
    const articlesInput = container.querySelector('#upload-articles') as HTMLInputElement;
    expect(articlesInput).not.toBeNull();
    expect(articlesInput.getAttribute('accept')).toContain('.docx');
    expect(articlesInput.getAttribute('accept')).toContain('.doc');
    expect(articlesInput.getAttribute('accept')).toContain('.pdf');
    expect(articlesInput.getAttribute('accept')).toContain('image/*');

    const docxBylaws = new File(['bylaws'], 'APCC_Bylaws.docx', { type: '' });
    fireEvent.change(articlesInput, { target: { files: [docxBylaws] } });

    await waitFor(() => expect(uploadMock).toHaveBeenCalledTimes(1));
    expect(uploadMock).toHaveBeenCalledWith(
      'nonprofit-assets',
      expect.stringMatching(/^np-1\/compliance\/articles_\d+$/),
      docxBylaws,
      {
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      },
    );
    expect(updateMock).toHaveBeenCalledWith('nonprofits', 'np-1', {
      compliance_articles_url: 'https://cdn.example/nonprofit-assets/np-1/compliance/articles_1',
    });
  });
});
