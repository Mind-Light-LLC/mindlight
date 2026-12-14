import React from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { CREATION_TOKENS as C } from '@styles/creationStudioTokens';
import styles from './coverField.module.css';
import { CoverTexture } from '../covers/CoverTexture';
import { GRAIN_COVERS, findGrainCover, type GrainCover } from '../covers/grainCovers';

/**
 * The record-agnostic cover control: the art band, a rail of generated covers,
 * and an upload.
 *
 * WHAT CHANGED AND WHY. The cover used to be a flat accent block with one "Add
 * a photo" button. An org with no photograph to hand had exactly one outcome,
 * so every record it created looked the same, and the sheet's own preview
 * disagreed with it: the composer painted the workspace accent while the card
 * painted a name-hashed brand ramp, which is how one screen showed the same
 * cover in green and in purple at once. Picking from the rail writes a real
 * gradient string to the record's colour column, which every existing renderer
 * already honours, so composer and card resolve to the same art.
 *
 * The kit does not upload. `onUpload` is supplied by the record integration,
 * because the storage path is per-record (`program-covers/…`, `event-covers/…`)
 * and because importing `@api` here would make the pattern kit depend on the
 * data layer. Upload failure is reported in place: the person is looking at the
 * control.
 */
export interface CoverFieldProps {
  /** An uploaded photograph. Wins over `color` when present. */
  imageUrl: string | null;
  /** The stored colour: a generated gradient, a bare hex, or null. */
  color: string | null;
  /** What to paint when there is neither: the record's own empty state. */
  fallback: React.ReactNode;
  accent: string;
  label: string;
  hint?: string;
  /** Resolves to a public URL, or null when the upload failed. */
  // eslint-disable-next-line no-unused-vars
  onUpload?: (file: File) => Promise<{ url: string | null; error?: string | null }>;
  /**
   * Turn the stored URL into one the browser can fetch. Supplied by the record
   * integration for the same reason `onUpload` is: the bucket and its signing
   * rules belong to the data layer, not to the pattern kit. Omit and the URL is
   * rendered as-is, which is right for a bucket that is genuinely public.
   */
  // eslint-disable-next-line no-unused-vars
  useDisplayUrl?: (url: string | null) => string | null;
  // eslint-disable-next-line no-unused-vars
  onChange: (next: { imageUrl: string | null; color: string | null }) => void;
  /** Band height. Condensed by default; the hero variant is taller. */
  height?: number;

  /**
   * The glyph vocabulary, supplied by the record integration so the kit stays
   * record-agnostic (Programs pass their lucide set; another record could pass
   * emoji). Omit to hide the icon affordance entirely.
   */
  iconOptions?: CoverIconOption[];
  /** The chosen glyph. `null` means "whatever the type implies", the default. */
  iconId?: string | null;
  /** Which glyph the record's type currently implies. Drives the Auto chip. */
  inferredIconId?: string | null;
  // eslint-disable-next-line no-unused-vars
  onIconChange?: (iconId: string | null) => void;
}

export interface CoverIconOption {
  id: string;
  label: string;
  /**
   * Rendered at a caller-chosen size. This was a single ReactNode, which meant
   * the rail chip and the glyph ON the cover were the same 15px element: the
   * chips looked right and the cover mark was a speck in the middle of a
   * 118px band, well under half what the record card draws.
   */
  // eslint-disable-next-line no-unused-vars
  render: (size: number) => React.ReactNode;
}

/** Default resolver: hand the URL back untouched. */
function identityUrl(url: string | null): string | null {
  return url;
}

export function CoverField({
  imageUrl,
  color,
  fallback,
  accent,
  label,
  hint,
  onUpload,
  useDisplayUrl,
  onChange,
  height = 118,
  iconOptions,
  iconId = null,
  inferredIconId = null,
  onIconChange,
}: CoverFieldProps): JSX.Element {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const chosen: GrainCover | null = findGrainCover(color);
  // Hook rules: call it unconditionally, with a no-op default, never behind a
  // branch on whether the caller supplied one.
  const displayUrl = (useDisplayUrl ?? identityUrl)(imageUrl);

  // The type's own glyph unless somebody overrode it. Rendering the resolved
  // one (not just the override) is the point: the person sees the mark their
  // category already implies, and can disagree with it in one tap.
  const activeIconId = iconId ?? inferredIconId;
  const activeIcon = iconOptions?.find((option) => option.id === activeIconId) ?? null;
  const showIcons = Array.isArray(iconOptions) && iconOptions.length > 0 && Boolean(onIconChange);

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    // Clear the input so picking the same file twice still fires a change.
    event.target.value = '';
    if (!file || !onUpload) return;

    setBusy(true);
    setError(null);
    try {
      const { url, error: uploadError } = await onUpload(file);
      if (!url) {
        setError(uploadError || 'Upload failed. Your other changes are kept.');
        return;
      }
      // A photograph supersedes generated art, but the gradient is kept so
      // removing the photo falls back to what was picked, not to nothing.
      onChange({ imageUrl: url, color });
    } finally {
      setBusy(false);
    }
  };

  const selectCover = (cover: GrainCover): void => {
    const already = chosen?.id === cover.id && !imageUrl;
    // Clicking the selected cover clears it, the same toggle CategoryChipField uses.
    onChange({ imageUrl: null, color: already ? null : cover.background });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
      <span style={LABEL_STYLE}>{label}</span>

      <div style={{ position: 'relative', height, borderRadius: '0.9rem', overflow: 'hidden' }}>
        {imageUrl ? (
          <img src={displayUrl ?? imageUrl} alt="" style={IMAGE_STYLE} />
        ) : chosen ? (
          <>
            <span style={{ position: 'absolute', inset: 0, background: chosen.background }} />
            <CoverTexture texture={chosen.texture} light={chosen.light} />
          </>
        ) : (
          fallback
        )}

        {/* The glyph sits ON the art, centred, the way the created record shows it. */}
        {activeIcon ? (
          <span
            data-testid="cover-icon"
            style={{ ...ICON_ON_ART, color: chosen?.light ? 'rgba(0,0,0,0.62)' : '#fff' }}
          >
            {activeIcon.render(COVER_GLYPH_SIZE)}
          </span>
        ) : null}

        <div style={OVERLAY_ROW}>
          {imageUrl || chosen ? (
            <button
              type="button"
              onClick={() => onChange({ imageUrl: null, color: null })}
              style={OVERLAY_BUTTON}
            >
              <X size={11} aria-hidden="true" />
              Clear
            </button>
          ) : null}
          {onUpload ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              style={{ ...OVERLAY_BUTTON, cursor: busy ? 'wait' : 'pointer' }}
            >
              {busy ? (
                <Loader2 size={11} aria-hidden="true" />
              ) : (
                <ImagePlus size={11} aria-hidden="true" />
              )}
              {busy ? 'Uploading' : imageUrl ? 'Replace' : 'Photo'}
            </button>
          ) : null}
        </div>
      </div>

      <div role="group" aria-label="Cover art" className={styles.rail} style={RAIL_STYLE}>
        {GRAIN_COVERS.map((cover) => {
          const pressed = !imageUrl && chosen?.id === cover.id;
          return (
            <button
              key={cover.id}
              type="button"
              aria-pressed={pressed}
              aria-label={cover.label}
              title={cover.label}
              onClick={() => selectCover(cover)}
              style={{
                ...SWATCH_STYLE,
                background: cover.background,
                outline: pressed ? `2px solid ${accent}` : 'none',
                outlineOffset: '2px',
              }}
            >
              <CoverTexture texture={cover.texture} light={cover.light} radius="0.5rem" />
            </button>
          );
        })}
      </div>

      {showIcons ? (
        <div role="group" aria-label="Icon" className={styles.rail} style={RAIL_STYLE}>
          <button
            type="button"
            aria-pressed={iconId === null}
            onClick={() => onIconChange?.(null)}
            title="Follow the type"
            style={{
              ...ICON_CHIP,
              width: 'auto',
              padding: '0 0.5rem',
              fontSize: '0.66rem',
              fontWeight: 700,
              color: iconId === null ? accent : C.muted,
              borderColor: iconId === null ? accent : C.borderSubtle,
            }}
          >
            Auto
          </button>
          {iconOptions?.map((option) => {
            const pressed = iconId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={pressed}
                aria-label={option.label}
                title={option.label}
                onClick={() => onIconChange?.(pressed ? null : option.id)}
                style={{
                  ...ICON_CHIP,
                  color: pressed ? accent : C.ink,
                  borderColor: pressed ? accent : C.borderSubtle,
                }}
              >
                {option.render(RAIL_GLYPH_SIZE)}
              </button>
            );
          })}
        </div>
      ) : null}

      {onUpload ? (
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          aria-label={`${label} upload`}
          onChange={(event) => void handleFile(event)}
          style={{ display: 'none' }}
        />
      ) : null}

      {error ? (
        <span role="alert" style={{ ...HINT_STYLE, fontWeight: 600, color: C.danger }}>
          {error}
        </span>
      ) : hint ? (
        <span style={HINT_STYLE}>{hint}</span>
      ) : null}
    </div>
  );
}

const LABEL_STYLE: React.CSSProperties = {
  fontSize: '0.8rem',
  fontWeight: 700,
  color: C.ink,
};

const HINT_STYLE: React.CSSProperties = {
  fontSize: '0.72rem',
  color: C.muted,
};

const IMAGE_STYLE: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
};

const RAIL_STYLE: React.CSSProperties = {
  display: 'flex',
  gap: '0.4rem',
  overflowX: 'auto',
  paddingBottom: '0.15rem',
  // No native scrollbar. On a Mac set to always-show, the rail drew a track
  // straight across the composer that read as a progress bar nobody had asked
  // for, directly above the real one.
  scrollbarWidth: 'none',
  msOverflowStyle: 'none',
};

const SWATCH_STYLE: React.CSSProperties = {
  position: 'relative',
  flex: '0 0 auto',
  width: '46px',
  height: '30px',
  borderRadius: '0.5rem',
  border: 'none',
  padding: 0,
  cursor: 'pointer',
  overflow: 'hidden',
};

/**
 * Matches `ProgramCoverImage`'s hero glyph, so the composer's cover and the
 * record's own hero draw the mark at the same weight rather than one looking
 * like a shrunken copy of the other.
 */
const COVER_GLYPH_SIZE = 46;

/** The rail chips are 30px targets; the glyph inside sits comfortably at 15. */
const RAIL_GLYPH_SIZE = 15;

const ICON_ON_ART: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  pointerEvents: 'none',
};

const ICON_CHIP: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flex: '0 0 auto',
  width: '30px',
  height: '30px',
  borderRadius: '0.5rem',
  border: `1px solid ${C.borderSubtle}`,
  background: 'transparent',
  padding: 0,
  cursor: 'pointer',
};

const OVERLAY_ROW: React.CSSProperties = {
  position: 'absolute',
  right: '0.55rem',
  bottom: '0.55rem',
  display: 'flex',
  gap: '0.35rem',
};

const OVERLAY_BUTTON: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.3rem',
  padding: '0.3rem 0.6rem',
  borderRadius: '999px',
  fontSize: '0.66rem',
  fontWeight: 700,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: '#fff',
  // These chips sit ON the art, so they stay dark in both scenes: a light chip
  // over a light cover is unreadable. Same token the event composer's cover
  // controls use, so the two creation surfaces agree.
  background: 'var(--ml-media-overlay-scrim)',
  border: '1px solid rgba(255, 255, 255, 0.22)',
  backdropFilter: 'blur(10px)',
  WebkitBackdropFilter: 'blur(10px)',
  cursor: 'pointer',
};
