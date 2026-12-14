/**
 * PhilReportEditorModal: modal markdown editor + live sanitized preview for Phil
 * report/document blocks, built on `@components/ui/Modal` (`DR-008`, `DR-010`).
 * No `any`. No em dashes.
 */

import React from 'react';
import { Download, FileText, RotateCcw } from 'lucide-react';
import { Modal } from '@components/ui/Modal';
import { accentGlass } from '@styles/accentGlass';
import { brand } from '@styles/palette';
import { renderText } from '../phil-chat-messages/renderText';
import { philAssistantMessageTextStyle } from '../../constants/philChatAssistantTypography';

export interface PhilReportEditorModalProps {
  open: boolean;
  initialTitle: string;
  initialBody: string;
  draftTitle: string;
  draftBody: string;
  downloadName: string;
  onSave: (next: { title: string; body: string }) => void;
  onDownload: (title: string, body: string) => void;
  onClose: () => void;
}

type EditorTab = 'edit' | 'preview';

const BDR = '1px solid var(--ml-color-border-subtle)';
const MUTED = 'var(--ml-color-text-muted)';
const INK = 'var(--ml-color-text-primary)';
const FIELD_ST = {
  border: BDR,
  background: 'var(--ml-color-surface-card)',
  color: INK,
  padding: '0.4rem 0.65rem',
} as const;
const BTN_ST = {
  border: BDR,
  background: 'transparent',
  color: MUTED,
  padding: '0.4rem 0.75rem',
} as const;
const FBTN = 'inline-flex cursor-pointer items-center gap-xs rounded-lg text-xs font-semibold';
const GOLD_BTN = {
  ...accentGlass(brand.gold),
  border: '1px solid var(--ml-color-accent-gold)',
  color: INK,
  padding: '0.4rem 0.75rem',
};

export function PhilReportEditorModal(p: PhilReportEditorModalProps) {
  const {
    open,
    initialTitle,
    initialBody,
    draftTitle,
    draftBody,
    downloadName,
    onSave,
    onDownload,
    onClose,
  } = p;
  const [title, setTitle] = React.useState(initialTitle);
  const [body, setBody] = React.useState(initialBody);
  const [tab, setTab] = React.useState<EditorTab>('edit');
  const titleRef = React.useRef<HTMLInputElement | null>(null);
  const editRef = React.useRef<HTMLButtonElement | null>(null);
  const previewRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setTitle(initialTitle);
    setBody(initialBody);
    setTab('edit');
  }, [open, initialTitle, initialBody]);

  const onTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const next: EditorTab =
      e.key === 'Home' ? 'edit' : e.key === 'End' ? 'preview' : tab === 'edit' ? 'preview' : 'edit';
    setTab(next);
    (next === 'edit' ? editRef : previewRef).current?.focus();
  };

  const effectiveTitle = title.trim() || draftTitle;

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      size="lg"
      layer="modal"
      initialFocusRef={titleRef as React.RefObject<HTMLElement>}
    >
      <Modal.Header
        title="Report editor"
        subtitle={downloadName}
        icon={FileText}
        onClose={onClose}
      />
      <Modal.Body padding="md">
        <div data-testid="phil-report-editor-modal">
          <div className="mb-3 flex flex-col gap-2">
            <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: MUTED }}>
              Document title
              <input
                ref={titleRef}
                type="text"
                data-testid="phil-report-editor-title-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg text-sm font-semibold"
                style={FIELD_ST}
              />
            </label>
            <div role="tablist" aria-label="Editor view mode" className="flex gap-2">
              {(['edit', 'preview'] as const).map((k) => {
                const active = tab === k;
                return (
                  <button
                    key={k}
                    ref={k === 'edit' ? editRef : previewRef}
                    type="button"
                    role="tab"
                    id={`phil-report-tab-${k}`}
                    aria-selected={active}
                    aria-controls={`phil-report-panel-${k}`}
                    tabIndex={active ? 0 : -1}
                    data-testid={`phil-report-editor-tab-${k}`}
                    onClick={() => setTab(k)}
                    onKeyDown={onTabKeyDown}
                    className="cursor-pointer rounded-full px-sm text-xs font-semibold"
                    style={{
                      ...(active ? accentGlass(brand.gold) : { background: 'transparent' }),
                      border: active ? '1px solid var(--ml-color-accent-gold)' : BDR,
                      color: active ? INK : MUTED,
                      paddingTop: '0.25rem',
                      paddingBottom: '0.25rem',
                    }}
                  >
                    {k === 'edit' ? 'Edit' : 'Preview'}
                  </button>
                );
              })}
            </div>
          </div>
          {tab === 'edit' ? (
            <div role="tabpanel" id="phil-report-panel-edit" aria-labelledby="phil-report-tab-edit">
              <textarea
                aria-label="Document markdown body"
                data-testid="phil-report-editor-body-input"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={14}
                className="min-h-64 w-full resize-y rounded-xl p-3 font-mono text-xs leading-relaxed"
                style={FIELD_ST}
              />
            </div>
          ) : (
            <div
              role="tabpanel"
              id="phil-report-panel-preview"
              aria-labelledby="phil-report-tab-preview"
              data-testid="phil-report-editor-preview"
              className="py-1"
              style={philAssistantMessageTextStyle}
            >
              {renderText(body)}
            </div>
          )}
        </div>
      </Modal.Body>
      <Modal.Footer align="between">
        <button
          type="button"
          data-testid="phil-report-editor-reset"
          onClick={() => {
            setTitle(draftTitle);
            setBody(draftBody);
          }}
          className={FBTN}
          style={BTN_ST}
        >
          <RotateCcw size={13} aria-hidden />
          <span>Reset to Phil&apos;s draft</span>
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="phil-report-editor-footer-close"
            onClick={onClose}
            className={FBTN}
            style={BTN_ST}
          >
            Close
          </button>
          <button
            type="button"
            data-testid="phil-report-editor-download"
            onClick={() => onDownload(effectiveTitle, body)}
            className={FBTN}
            style={BTN_ST}
          >
            <Download size={13} aria-hidden />
            <span>Download .md</span>
          </button>
          <button
            type="button"
            data-testid="phil-report-editor-save"
            onClick={() => onSave({ title: effectiveTitle, body })}
            className={FBTN}
            style={GOLD_BTN}
          >
            Save changes
          </button>
        </div>
      </Modal.Footer>
    </Modal>
  );
}
