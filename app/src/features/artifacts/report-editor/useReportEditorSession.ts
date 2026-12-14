import { useEffect, useRef, useState } from 'react';
import { useEditor } from '@tiptap/react';
import { verifyCapturedReportLogo } from '@lib/export/reportAssets';
import { createReportExtensions } from './extensions';
import { copy, normalizeEditorBody, unsupportedPaste } from './model';
import { withoutSections } from './outline';
import { ReportEditorSaveError, type ReportEditorProps, type ReportExportFormat } from './types';
import { useReportDraft } from './useReportDraft';

/**
 * Everything the report editor needs beyond its draft state: the TipTap
 * editor bound to that draft, the verified logo, the PDF preview blob and the
 * export action. Lifted out of `ReportEditor` when the layout became the
 * Studio (T400), so the layout files hold layout and this file holds the
 * session. The behaviours the editor tests pin (paste refusal, the preview
 * blob check, exports only from a saved version) live here unchanged.
 */
export type ExportFormat = ReportExportFormat | 'preview';
interface ExportOptions {
  /** Outline indexes of the sections to leave out of the file. */
  omitSections?: ReadonlySet<number>;
}

export function useReportEditorSession(props: ReportEditorProps) {
  const state = useReportDraft(props);
  const current = useRef(state);
  current.current = state;
  const [preview, setPreview] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [logo, setLogo] = useState<string | null>(null);
  const disabled = Boolean(state.busy || state.incoming || state.loadingIssue);
  const unsaved = state.saved.version < 1;
  const editor = useEditor(
    {
      extensions: createReportExtensions(() => current.current.draft),
      content: state.loadingIssue ? { type: 'doc', content: [] } : state.draft,
      immediatelyRender: true,
      editable: !disabled,
      editorProps: {
        attributes: { role: 'textbox', 'aria-label': 'Report narrative', 'aria-multiline': 'true' },
        handleDOMEvents: {
          paste: (_view, event) => {
            const html = event.clipboardData?.getData('text/html');
            if (!html || !unsupportedPaste(html)) return false;
            event.preventDefault();
            current.current.setError(
              new ReportEditorSaveError(
                'invalid',
                'Unsupported pasted content. Your report is unchanged. Paste plain text or a simple rectangular table.',
              ),
            );
            return true;
          },
        },
      },
      onUpdate: ({ editor: active }) => {
        const doc = copy(current.current.draft);
        doc.content = normalizeEditorBody(active.getJSON().content ?? []);
        current.current.edit(doc);
      },
    },
    [state.epoch],
  );
  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [editor, disabled]);
  useEffect(() => {
    if (!preview) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(preview);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [preview]);
  useEffect(() => {
    setPreview(null);
  }, [state.epoch]);
  useEffect(() => {
    let active = true;
    setLogo(null);
    const asset = state.saved.doc.attrs.reporting.brand.logo;
    if (asset.state === 'captured')
      void verifyCapturedReportLogo(copy(asset)).then((result) => {
        if (!active) return;
        if (result.value) setLogo(asset.dataUrl);
        else
          current.current.setError(
            new ReportEditorSaveError(
              'invalid',
              result.issues.map((issue) => issue.message).join(' '),
            ),
          );
      });
    return () => {
      active = false;
    };
  }, [state.saved]);

  /**
   * Exports use the SAVED version only; a dirty or unsettled draft is refused
   * upstream. Leaving sections out (the drawer's choice) trims a copy of that
   * version; the saved record is never touched.
   */
  async function exportReport(format: ExportFormat, options: ExportOptions = {}) {
    if (state.dirty || state.retry || disabled) return;
    const revision = copy(state.saved);
    if (options.omitSections?.size)
      revision.doc.content = withoutSections(revision.doc.content, options.omitSections);
    await state.perform('Preparing your document', async () => {
      if (format !== 'preview') {
        await props.onExport(revision, format);
        return;
      }
      const { blob } = await props.onPreview(revision);
      if (!(blob instanceof Blob) || blob.type !== 'application/pdf' || !blob.size)
        throw new ReportEditorSaveError(
          'invalid',
          'The PDF preview was not generated. Your report is retained; try preview again.',
        );
      setPreview(blob);
    });
  }

  const canExport = !(disabled || state.dirty || state.retry || unsaved);

  return {
    state,
    editor,
    disabled,
    unsaved,
    logo,
    previewUrl,
    closePreview: () => setPreview(null),
    exportReport,
    canExport,
    letterhead: props.letterhead ?? null,
    canRefresh: Boolean(props.onRefresh),
  };
}

export type ReportEditorSession = ReturnType<typeof useReportEditorSession>;
