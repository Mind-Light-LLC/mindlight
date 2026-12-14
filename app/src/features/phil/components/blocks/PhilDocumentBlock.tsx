import React from 'react';
import { Download, FileText, Maximize2, Minimize2, Pencil } from 'lucide-react';
import type {
  PhilCitation,
  PhilDocumentBlock as PhilDocumentBlockData,
} from '@/types/philEnvelope';
import { renderText } from '../phil-chat-messages/renderText';
import { philAssistantMessageTextStyle } from '../../constants/philChatAssistantTypography';
import { PhilBlockCitations } from './PhilBlockCitations';
import { PhilReportEditorModal } from './PhilReportEditorModal';

/**
 * Document block: a board report, an LOI or a grant narrative rendered as a
 * DOCUMENT, not as a chat bubble. The surface is a titled page: a header naming
 * the document, a body set at a readable measure (roughly 68 characters per line,
 * the measure long-form prose is actually read at), and an affordance to open it
 * full width when the reader wants the whole column.
 *
 * The body goes through the EXISTING `renderText` sanitizer, the same single
 * DOMPurify-backed markdown subset `PhilProseBlock` uses. No second markdown
 * engine, no second unsanitized path.
 *
 * Typography is SHARED, not restated: the body paints through
 * `philAssistantMessageTextStyle` and the header derives its family and color from
 * that same constant. A document is Phil still talking, so it must not change
 * voice mid-turn (a local type scale on one block is exactly how an answer once
 * jumped font families the instant streaming ended).
 *
 * No `any`.
 */

export interface PhilDocumentBlockProps {
  block: PhilDocumentBlockData;
  /** Citations channel: navigate to a citation's source tab (see `PhilBlockContext`). */
  onCitationActivate?: (citation: PhilCitation) => void;
  'data-testid'?: string;
}

/** The measure long-form prose is read at. Wider than this and the eye loses the line. */
const READABLE_MEASURE = '68ch';

const GOLD = 'var(--ml-color-accent-gold, #D4AF37)';
const MUTED = 'var(--ml-color-text-muted, #6B7280)';
const HAIRLINE = '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))';

const surfaceStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  borderRadius: '16px',
  background: 'var(--ml-color-surface-elevated, #FFFFFF)',
  border: HAIRLINE,
  marginTop: '0.6rem',
  overflow: 'hidden',
  boxSizing: 'border-box',
  width: '100%',
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.75rem',
  padding: '0.9rem 1.15rem',
  borderBottom: HAIRLINE,
};

const iconTileStyle: React.CSSProperties = {
  width: '38px',
  height: '38px',
  borderRadius: '10px',
  background: 'var(--ml-color-accent-gold-soft, rgba(212,175,55,0.12))',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

/**
 * The document title. It borrows the family, optical sizing and color token from
 * the shared assistant stack and only steps the size and weight up, so the header
 * reads as the same voice as the body rather than as a second type system.
 */
const titleStyle: React.CSSProperties = {
  fontFamily: philAssistantMessageTextStyle.fontFamily,
  fontOpticalSizing: philAssistantMessageTextStyle.fontOpticalSizing,
  color: philAssistantMessageTextStyle.color,
  fontSize: '1.16rem',
  lineHeight: 1.35,
  fontWeight: 600,
  margin: 0,
};

const metaStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.72rem',
  fontWeight: 500,
  color: MUTED,
  marginTop: '0.15rem',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const actionStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.3rem',
  padding: '0.32rem 0.6rem',
  borderRadius: '999px',
  border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.1))',
  background: 'transparent',
  color: MUTED,
  fontSize: '0.7rem',
  fontWeight: 600,
  cursor: 'pointer',
  flexShrink: 0,
};

/** The file name a reader saves this document as. Falls back to a slug of the title. */
function resolveDownloadName(block: PhilDocumentBlockData): string {
  const explicit = typeof block.downloadName === 'string' ? block.downloadName.trim() : '';
  if (explicit.length > 0) return explicit;
  const base = block.title
    .trim()
    .replace(/[^\w\s.-]/g, '')
    .replace(/\s+/g, '-');
  return `${base.length > 0 ? base : 'document'}.md`;
}

/**
 * Save the document body as a file. Uses a short-lived object URL rather than a
 * `data:` href so the markdown never has to be URL-encoded into the DOM. Guarded
 * so a runtime without `URL.createObjectURL` is a no-op, never a throw.
 */
function saveDocument(body: string, fileName: string): void {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
  const href = URL.createObjectURL(new Blob([body], { type: 'text/markdown;charset=utf-8' }));
  const anchor = window.document.createElement('a');
  anchor.href = href;
  anchor.download = fileName;
  window.document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}

export function PhilDocumentBlock({
  block,
  onCitationActivate,
  'data-testid': testId = 'phil-block-document',
}: PhilDocumentBlockProps) {
  const [expanded, setExpanded] = React.useState(false);
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [savedTitle, setSavedTitle] = React.useState(block.title);
  const [savedBody, setSavedBody] = React.useState(block.body);
  const titleId = React.useId();

  React.useEffect(() => {
    setSavedTitle(block.title);
    setSavedBody(block.body);
  }, [block.title, block.body]);

  const isEdited = savedTitle !== block.title || savedBody !== block.body;
  const downloadName = resolveDownloadName({ ...block, title: savedTitle });

  const bodyStyle: React.CSSProperties = {
    ...philAssistantMessageTextStyle,
    maxWidth: expanded ? '100%' : READABLE_MEASURE,
    maxHeight: expanded ? 'none' : '12rem',
    overflow: expanded ? 'visible' : 'hidden',
    padding: '1.1rem 1.15rem 0.9rem',
    boxSizing: 'border-box',
  };

  return (
    <article
      style={surfaceStyle}
      data-testid={testId}
      data-block-kind="document"
      data-document-expanded={expanded ? 'true' : 'false'}
      data-document-format={block.format}
      aria-labelledby={titleId}
    >
      <header style={headerStyle}>
        <div aria-hidden style={iconTileStyle}>
          <FileText size={18} color={GOLD} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 id={titleId} style={titleStyle} data-testid="phil-block-document-title">
            {savedTitle}
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span style={metaStyle}>Document · {downloadName}</span>
            {isEdited ? (
              <span
                data-testid="phil-block-document-edited-badge"
                style={{
                  fontSize: '0.66rem',
                  fontWeight: 600,
                  padding: '0.08rem 0.42rem',
                  borderRadius: '999px',
                  background: 'var(--ml-color-accent-gold-soft)',
                  border: '1px solid var(--ml-color-accent-gold)',
                  color: 'var(--ml-color-text-primary)',
                }}
              >
                Edited by you
              </span>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          style={actionStyle}
          data-testid="phil-block-document-edit"
          onClick={() => setEditorOpen(true)}
        >
          <Pencil size={12} aria-hidden />
          <span>Open and edit</span>
        </button>
        <button
          type="button"
          style={actionStyle}
          data-testid="phil-block-document-expand"
          aria-pressed={expanded}
          aria-label={expanded ? 'Show at reading width' : 'Open full width'}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? <Minimize2 size={12} aria-hidden /> : <Maximize2 size={12} aria-hidden />}
          <span>{expanded ? 'Reading width' : 'Full width'}</span>
        </button>
        <button
          type="button"
          style={actionStyle}
          data-testid="phil-block-document-download"
          aria-label={`Download ${savedTitle}`}
          onClick={() => saveDocument(savedBody, downloadName)}
        >
          <Download size={12} aria-hidden />
          <span>Download</span>
        </button>
      </header>

      <div style={bodyStyle} data-testid="phil-block-document-body">
        {renderText(savedBody)}
      </div>

      <PhilBlockCitations
        citations={block.citations}
        onCitationActivate={onCitationActivate}
        style={{ padding: '0 1.15rem 0.95rem', marginTop: 0 }}
      />

      <PhilReportEditorModal
        open={editorOpen}
        initialTitle={savedTitle}
        initialBody={savedBody}
        draftTitle={block.title}
        draftBody={block.body}
        downloadName={downloadName}
        onSave={({ title, body }) => {
          setSavedTitle(title);
          setSavedBody(body);
          setEditorOpen(false);
        }}
        onDownload={(title, body) => saveDocument(body, resolveDownloadName({ ...block, title }))}
        onClose={() => setEditorOpen(false)}
      />
    </article>
  );
}
