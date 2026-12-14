import type { CSSProperties } from 'react';
import { THEME_COLOR_OPTIONS } from '@styles/tokens';
import {
  DOCUMENT_PAPER,
  isHexColor,
  signatureLine,
  type Letterhead,
} from '@lib/export/reportStandards';
import { SETTINGS_THEME as T } from '../shell';

/**
 * The letterhead as it prints, drawn from the same `Letterhead` every
 * exporter derives. White paper in both scenes on purpose: this is the
 * organization's document, not a Mind Light surface, and the one colour on
 * it is the organization's own.
 *
 * Accent precedence copies `resolveDocumentTheme` (an explicit appearance
 * accent, then the coarse theme_color enum, then a hex theme_color, then the
 * platform gold) without importing the artifacts barrel, which would carry
 * the whole report editor into the Settings chunk.
 */
const {
  ground: PAPER,
  ink: INK,
  caption: CAPTION,
  rule: RULE,
  fallbackAccent: PLATFORM_ACCENT,
} = DOCUMENT_PAPER;
const PAPER_FONT = '"Liberation Sans", Arimo, Arial, Helvetica, sans-serif';

export function letterheadAccent(themeColor: string | null, appearance: unknown): string {
  const bag =
    appearance && typeof appearance === 'object' && !Array.isArray(appearance)
      ? (appearance as Record<string, unknown>)
      : null;
  const explicit = typeof bag?.accentHex === 'string' ? bag.accentHex.trim() : '';
  if (isHexColor(explicit)) return explicit;
  const preset = THEME_COLOR_OPTIONS.find((option) => option.key === themeColor);
  if (preset) return preset.color;
  if (isHexColor(themeColor)) return themeColor;
  return PLATFORM_ACCENT;
}

const paper: CSSProperties = {
  background: PAPER,
  color: INK,
  border: `1px solid ${DOCUMENT_PAPER.edge}`,
  borderRadius: 6,
  padding: '1.5rem 1.6rem 1.25rem',
  fontFamily: PAPER_FONT,
  fontSize: '0.72rem',
  lineHeight: 1.45,
  boxShadow: '0 18px 48px rgba(15, 23, 42, 0.10)',
  minWidth: 0,
};

const ghost = (width: string): CSSProperties => ({
  height: 7,
  width,
  borderRadius: 4,
  background: DOCUMENT_PAPER.ghost,
  margin: '6px 0',
});

export type LetterheadPreviewProps = {
  letterhead: Letterhead;
  appearance?: unknown;
};

export const LetterheadPreview = ({ letterhead, appearance }: LetterheadPreviewProps) => {
  const accent = letterheadAccent(letterhead.themeColor, appearance);
  const { standards } = letterhead;
  const initial = letterhead.displayName.trim().charAt(0).toUpperCase() || 'O';
  const prepared = signatureLine('Prepared by', standards.preparer);
  const reviewed = signatureLine('Reviewed by', standards.reviewer);
  const signed = signatureLine('Signed by', standards.signer);
  const pageLabel = standards.pageSize === 'a4' ? 'A4' : 'Letter';
  const heading: CSSProperties = {
    fontSize: '0.62rem',
    fontWeight: 700,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    color: accent,
    margin: '0.9rem 0 0.4rem',
    paddingBottom: 3,
    borderBottom: `1px solid ${RULE}`,
  };

  return (
    <figure style={{ margin: 0 }} aria-label="Letterhead preview">
      <div style={{ ...paper, borderTop: `5px solid ${accent}` }} data-testid="letterhead-preview">
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
            borderBottom: `1px solid ${RULE}`,
            paddingBottom: 10,
            marginBottom: 6,
          }}
        >
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
            {letterhead.logoUrl ? (
              <img
                src={letterhead.logoUrl}
                alt=""
                width={44}
                height={44}
                style={{ width: 44, height: 44, objectFit: 'contain', flex: 'none' }}
              />
            ) : (
              <div
                aria-hidden
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 8,
                  background: accent,
                  color: PAPER,
                  display: 'grid',
                  placeItems: 'center',
                  fontWeight: 700,
                  fontSize: '1rem',
                  flex: 'none',
                }}
              >
                {initial}
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '0.8rem' }}>{letterhead.displayName}</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 700, lineHeight: 1.15 }}>
                Any report
              </div>
              <div style={{ color: CAPTION, overflowWrap: 'anywhere' }}>
                {[letterhead.addressLine, letterhead.ein ? `EIN ${letterhead.ein}` : null]
                  .filter(Boolean)
                  .join(' · ') || 'Address and EIN print here once they are on file.'}
              </div>
              {(letterhead.phone || letterhead.website) && (
                <div style={{ color: CAPTION }}>
                  {[letterhead.phone, letterhead.website].filter(Boolean).join(' · ')}
                </div>
              )}
            </div>
          </div>
          {standards.footer.draftWatermark && (
            <div
              style={{
                fontSize: '0.6rem',
                fontWeight: 700,
                letterSpacing: '0.12em',
                color: DOCUMENT_PAPER.warning,
                border: `1px solid ${DOCUMENT_PAPER.warning}`,
                padding: '2px 7px',
                borderRadius: 4,
                flex: 'none',
              }}
            >
              DRAFT
            </div>
          )}
        </header>
        <div style={heading}>Section heading in your color</div>
        <div style={ghost('100%')} />
        <div style={ghost('100%')} />
        <div style={ghost('60%')} />
        <div style={heading}>Another section</div>
        <div style={ghost('100%')} />
        <div style={ghost('55%')} />
        {(prepared || reviewed || signed) && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
              gap: 16,
              marginTop: '1.2rem',
            }}
          >
            {[prepared, reviewed, signed].filter(Boolean).map((line) => (
              <div
                key={line as string}
                style={{ borderTop: `1px solid ${INK}`, paddingTop: 4, fontSize: '0.66rem' }}
              >
                {line}
              </div>
            ))}
          </div>
        )}
        <footer
          style={{
            marginTop: '1.1rem',
            paddingTop: 8,
            borderTop: `1px solid ${RULE}`,
            display: 'flex',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            fontSize: '0.6rem',
            color: CAPTION,
          }}
        >
          <span style={{ minWidth: 0 }}>
            {[
              standards.footer.pageNumbers ? letterhead.displayName : null,
              ...letterhead.footerLines,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {standards.footer.pageNumbers && <span>Page 1 of 1</span>}
        </footer>
      </div>
      <figcaption
        style={{
          margin: '0.5rem 0 0',
          textAlign: 'center',
          fontSize: '0.74rem',
          color: T.muted,
          fontFamily: T.font,
        }}
      >
        How every report starts, on {pageLabel} paper. Fonts are embedded, so it opens the same
        everywhere.
      </figcaption>
    </figure>
  );
};
