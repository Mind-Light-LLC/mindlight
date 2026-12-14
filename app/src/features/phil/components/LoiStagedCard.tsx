import { brand } from '@styles/palette';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
/**
 * LoiStagedCard: the chat result card for a STAGED LOI / application-folder action.
 *
 * Two shapes:
 *   - folder: reuses `EntityCreatedCard` to show the staged application folder (the
 *     folder label as the title, an honest "staged" status).
 *   - loi: shows the composed-section summary, the honest placeholder list (what still
 *     needs data / confirmation, never fabricated), and a download affordance that
 *     assembles the `.docx` at approval time by calling the INJECTED `buildNarrativeDocx`
 *     seam on the staged section payload.
 *
 * The component takes its data as props and the `buildNarrativeDocx` seam by injection
 * (no `@lib/supabaseClient`, no Edge import, no DOM work at module load). The download
 * handler guards `document` / `URL` exactly like the grants `ExportPanel.downloadBlob`,
 * so it is a no-op in a non-DOM (SSR / test) context rather than throwing.
 *
 * No `any`. No em dashes. Mind Light tokens (gold brand, warm surfaces).
 */

import React from 'react';
import { FileText, Check, AlertCircle, Download } from 'lucide-react';
import { EntityCreatedCard } from './EntityCreatedCard';

/** The composed LOI sections (mirror of the Edge `LoiSections` shape). */
export interface LoiStagedSections {
  about: string;
  theNeed: string;
  ourPrograms: string;
  alignment: string;
}

/** The `ExportInput` shape the injected `buildNarrativeDocx` seam consumes. */
export interface LoiExportInputView {
  title: string;
  questionAnswers: Record<string, { content: string }>;
  nofoParsedQuestions: Array<{ id: string; text: string }>;
}

/** The staged folder result. */
export interface LoiFolderResult {
  kind: 'folder';
  /** The folder display label (or a default when the user gave none). */
  folderLabel: string;
}

/** The staged LOI result: the composed sections, the honest placeholders, the title. */
export interface LoiDocxResult {
  kind: 'loi';
  title: string;
  sections: LoiStagedSections;
  placeholders: string[];
  /** Pre-mapped export input for the `.docx` builder (built by the Edge mapper). */
  exportInput: LoiExportInputView;
}

export type LoiStagedResult = LoiFolderResult | LoiDocxResult;

export interface LoiStagedCardProps {
  result: LoiStagedResult;
  /**
   * The injected `.docx` builder seam (the browser `buildNarrativeDocx`). Called only on
   * the download affordance, at approval time. Injected so the card is testable with a
   * fake and never imports the heavy `docx` pipeline at module load.
   */
  buildDocx: (input: LoiExportInputView) => Promise<Blob>;
}

const SECTION_LABELS: ReadonlyArray<{ id: keyof LoiStagedSections; heading: string }> = [
  { id: 'about', heading: 'About Us' },
  { id: 'theNeed', heading: 'The Need' },
  { id: 'ourPrograms', heading: 'Our Programs' },
  { id: 'alignment', heading: 'Alignment' },
];

/** A short single-line preview of a section body. */
function preview(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= 120) return trimmed;
  return `${trimmed.slice(0, 120).trimEnd()}...`;
}

/** Download a Blob, guarding non-DOM contexts exactly like `ExportPanel.downloadBlob`. */
function downloadDocxBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

const GOLD = String(accentGlass(brand.gold).background);

const LoiDocxCard: React.FC<{
  result: LoiDocxResult;
  buildDocx: LoiStagedCardProps['buildDocx'];
}> = ({ result, buildDocx }) => {
  const [busy, setBusy] = React.useState(false);

  const onDownload = React.useCallback(async () => {
    setBusy(true);
    try {
      const blob = await buildDocx(result.exportInput);
      const safe = result.title.trim().length > 0 ? result.title.trim() : 'Letter of Intent';
      downloadDocxBlob(blob, `${safe}.docx`);
    } finally {
      setBusy(false);
    }
  }, [buildDocx, result.exportInput, result.title]);

  return (
    <div
      style={{
        borderRadius: '14px',
        background: String(neutralGlass().background),
        border: '1px solid rgba(0,0,0,0.06)',
        marginTop: '0.6rem',
        maxWidth: '460px',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          padding: '0.85rem 1rem',
          borderBottom: '1px solid rgba(0,0,0,0.05)',
        }}
      >
        <div
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '9px',
            background: `${GOLD}14`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <FileText size={17} color={GOLD} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: '0.84rem',
              fontWeight: 700,
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            Letter of Intent staged
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              marginTop: '0.1rem',
            }}
          >
            <Check size={11} color="#22C55E" />
            <span
              style={{
                fontSize: '0.72rem',
                color: 'var(--ml-color-text-muted, #6B7280)',
                fontWeight: 500,
              }}
            >
              Staged for your approval
            </span>
          </div>
        </div>
      </div>

      <div style={{ padding: '0.75rem 1rem' }}>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {SECTION_LABELS.map(({ id, heading }) => (
            <li key={id} style={{ marginBottom: '0.5rem' }}>
              <div
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: 'var(--ml-color-text-muted, #374151)',
                }}
              >
                {heading}
              </div>
              <div
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--ml-color-text-muted, #6B7280)',
                  marginTop: '0.1rem',
                }}
              >
                {preview(result.sections[id])}
              </div>
            </li>
          ))}
        </ul>

        {result.placeholders.length > 0 && (
          <div
            style={{
              marginTop: '0.6rem',
              padding: '0.6rem 0.7rem',
              borderRadius: '10px',
              background: String(neutralGlass().background),
              border: '1px solid rgba(212,175,55,0.25)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontSize: '0.7rem',
                fontWeight: 700,
                color: 'var(--ml-color-danger-ink, #92400E)',
              }}
            >
              <AlertCircle size={12} color="var(--ml-color-danger-ink, #B45309)" />
              Still needs your input
            </div>
            <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.1rem' }}>
              {result.placeholders.map((p) => (
                <li
                  key={p}
                  style={{
                    fontSize: '0.7rem',
                    color: 'var(--ml-color-danger-ink, #92400E)',
                    marginBottom: '0.1rem',
                  }}
                >
                  {p}
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          onClick={onDownload}
          disabled={busy}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            marginTop: '0.7rem',
            padding: '0.45rem 0.8rem',
            borderRadius: '9px',
            border: 'none',
            background: GOLD,
            color: '#1a1a1a',
            fontSize: '0.74rem',
            fontWeight: 700,
            cursor: busy ? 'default' : 'pointer',
            opacity: busy ? 0.7 : 1,
          }}
        >
          <Download size={13} />
          {busy ? 'Preparing...' : 'Download .docx'}
        </button>
      </div>
    </div>
  );
};

/**
 * The staged-LOI / folder result card. Folder results reuse `EntityCreatedCard`; LOI
 * results render the composed-section summary, the honest placeholder list, and the
 * download affordance.
 */
export const LoiStagedCard: React.FC<LoiStagedCardProps> = ({ result, buildDocx }) => {
  if (result.kind === 'folder') {
    return (
      <EntityCreatedCard
        data={{
          type: 'program',
          id: 'staged-application-folder',
          title: result.folderLabel,
          status: 'staged for approval',
        }}
      />
    );
  }
  return <LoiDocxCard result={result} buildDocx={buildDocx} />;
};
