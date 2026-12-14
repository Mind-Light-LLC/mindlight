import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { PhilDocumentBlock } from './PhilDocumentBlock';
import { philAssistantMessageTextStyle } from '../../constants/philChatAssistantTypography';
import type { PhilDocumentBlock as PhilDocumentBlockData } from '@/types/philEnvelope';

function docBlock(fields: Partial<PhilDocumentBlockData> = {}): PhilDocumentBlockData {
  return {
    kind: 'document',
    title: 'Q3 board report',
    format: 'markdown',
    body: 'Opening paragraph.',
    ...fields,
  };
}

describe('PhilDocumentBlock', () => {
  it('renders a document surface with a titled header, not a chat bubble', () => {
    render(<PhilDocumentBlock block={docBlock()} />);
    const root = screen.getByTestId('phil-block-document');
    expect(root.tagName).toBe('ARTICLE');
    expect(root).toHaveAttribute('data-block-kind', 'document');
    expect(root).toHaveAttribute('data-document-format', 'markdown');
    const title = screen.getByTestId('phil-block-document-title');
    expect(title.tagName).toBe('H3');
    expect(title).toHaveTextContent('Q3 board report');
    // The header labels the surface for assistive tech.
    expect(root.getAttribute('aria-labelledby')).toBe(title.id);
  });

  it('sets the body at Phil prose typography so the voice does not change mid-turn', () => {
    render(<PhilDocumentBlock block={docBlock()} />);
    expect(screen.getByTestId('phil-block-document-body')).toHaveStyle({
      fontFamily: String(philAssistantMessageTextStyle.fontFamily),
      fontSize: String(philAssistantMessageTextStyle.fontSize),
      lineHeight: String(philAssistantMessageTextStyle.lineHeight),
    });
  });

  it('starts at a readable measure and opens full width on the expand affordance', () => {
    render(<PhilDocumentBlock block={docBlock()} />);
    const root = screen.getByTestId('phil-block-document');
    expect(root).toHaveAttribute('data-document-expanded', 'false');
    expect(screen.getByTestId('phil-block-document-body')).toHaveStyle({ maxWidth: '68ch' });

    const expand = screen.getByTestId('phil-block-document-expand');
    expect(expand).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(expand);

    expect(root).toHaveAttribute('data-document-expanded', 'true');
    expect(screen.getByTestId('phil-block-document-body')).toHaveStyle({ maxWidth: '100%' });
    expect(screen.getByTestId('phil-block-document-expand')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('renders the body markdown through the shared sanitizer', () => {
    const { container } = render(
      <PhilDocumentBlock block={docBlock({ body: '## Finances\n**Runway** is 7 months.' })} />,
    );
    expect(container.querySelector('strong')).not.toBeNull();
    expect(screen.getByTestId('phil-block-document-body')).toHaveTextContent('Runway');
    expect(screen.getByTestId('phil-block-document-body')).toHaveTextContent('Finances');
  });

  it('strips a script payload from the body (asserts sanitization)', () => {
    const { container } = render(
      <PhilDocumentBlock
        block={docBlock({ body: 'safe text <script>window.__pwned = true;</script>' })}
      />,
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.innerHTML).not.toContain('__pwned');
    expect(screen.getByTestId('phil-block-document-body')).toHaveTextContent('safe text');
  });

  it('offers the declared downloadName, and a title-derived one when absent', () => {
    const { unmount } = render(
      <PhilDocumentBlock block={docBlock({ downloadName: 'q3-board-report.md' })} />,
    );
    expect(screen.getByTestId('phil-block-document')).toHaveTextContent('q3-board-report.md');
    expect(screen.getByTestId('phil-block-document-download')).toBeInTheDocument();
    unmount();

    render(<PhilDocumentBlock block={docBlock()} />);
    expect(screen.getByTestId('phil-block-document')).toHaveTextContent('Q3-board-report.md');
  });

  it('renders block.citations as pills instead of dropping them', () => {
    render(
      <PhilDocumentBlock
        block={docBlock({
          citations: [{ kind: 'program', programId: 'p1', sourceClass: 'verified_internal' }],
        })}
      />,
    );
    expect(screen.getByTestId('phil-block-citations')).toBeInTheDocument();
    expect(screen.getByTestId('phil-citation-pill')).toBeInTheDocument();
  });

  it('renders no citation row when the document carries none', () => {
    render(<PhilDocumentBlock block={docBlock()} />);
    expect(screen.queryByTestId('phil-block-citations')).toBeNull();
  });

  it('caps unexpanded inline height and expands cleanly on Full width', () => {
    render(<PhilDocumentBlock block={docBlock()} />);
    const body = screen.getByTestId('phil-block-document-body');
    expect(body).toHaveStyle({ maxHeight: '12rem', overflow: 'hidden' });

    fireEvent.click(screen.getByTestId('phil-block-document-expand'));
    expect(body).toHaveStyle({ maxHeight: 'none', overflow: 'visible' });
  });

  it('opens the report editor modal, saves local edits with an Edited by you badge, and downloads edited text', async () => {
    resetOverlayRuntime();
    const user = userEvent.setup();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    const blobs: Blob[] = [];
    const byId = (s: string) => screen.getByTestId(s);
    const qId = (s: string) => screen.queryByTestId(s);
    URL.createObjectURL = vi.fn((b: Blob) => {
      blobs.push(b);
      return 'blob:mock-url';
    });
    URL.revokeObjectURL = vi.fn();

    try {
      render(<PhilDocumentBlock block={docBlock()} />);
      expect(qId('phil-block-document-edited-badge')).toBeNull();
      await user.click(byId('phil-block-document-edit'));
      expect(byId('phil-report-editor-modal')).toBeInTheDocument();

      await user.clear(byId('phil-report-editor-title-input'));
      await user.type(byId('phil-report-editor-title-input'), 'Q3 revised');
      await user.clear(byId('phil-report-editor-body-input'));
      await user.type(byId('phil-report-editor-body-input'), 'Revised **metrics**.');
      await user.click(byId('phil-report-editor-save'));

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(byId('phil-block-document-title')).toHaveTextContent('Q3 revised');
      expect(byId('phil-block-document-edited-badge')).toHaveTextContent('Edited by you');
      expect(byId('phil-block-document-body')).toHaveTextContent('Revised metrics.');

      await user.click(byId('phil-block-document-download'));
      expect(blobs).toHaveLength(1);
      const text = await new Promise<string>((res) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result ?? ''));
        r.readAsText(blobs[0]);
      });
      expect(text).toBe('Revised **metrics**.');

      await user.click(byId('phil-block-document-edit'));
      await user.click(byId('phil-report-editor-reset'));
      await user.click(byId('phil-report-editor-save'));
      expect(qId('phil-block-document-edited-badge')).toBeNull();
      expect(byId('phil-block-document-title')).toHaveTextContent('Q3 board report');
      expect(byId('phil-block-document-body')).toHaveTextContent('Opening paragraph.');
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });
});
