import React from 'react';
import {
  GlassSheet,
  GlassButton,
  creatorSheetStyle,
  CREATOR_SHEET_NARROW_QUERY,
} from '@components/ui/glass';
import { typography } from '@styles/tokens';
import { CREATION_TOKENS as C, CREATION_ROOT_PROPS } from '@styles/creationStudioTokens';

/**
 * The Blueprint sheet scaffold: a right-anchored desktop glass sheet (a bottom
 * sheet under 640px) with an accent header, an optional "Why now" slot, a
 * two-pane body (a typed composer plus a live in-sheet preview pane), and a
 * footer with a single primary action.
 *
 * THIS IS THE CREATION-MODAL STANDARD. Every record type creates through it:
 * Programs, Campaigns, Volunteer opportunities, and Events as it converges.
 * Adding a record type means supplying a composer, a preview and a draft
 * contract, never a new sheet: the chrome (padding, the accent rule, the
 * progress rail, the error region, the single primary action, the responsive
 * switch to a bottom sheet) lives here so all of them move together and none
 * of them drift.
 *
 * Record-agnostic: the composer and preview are passed in by the record-type
 * integration. Focus trap, Escape / scrim close, and reduced-motion all come
 * from GlassSheet. Under 640px the panel switches to `side="bottom"`, the body
 * stacks single-column, and the preview collapses below the composer.
 */
export interface BlueprintSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  accent: string;
  /** Accessible name for the dialog. */
  ariaLabel: string;
  whyNow?: React.ReactNode;
  composer: React.ReactNode;
  preview: React.ReactNode;
  primaryLabel: string;
  onPrimary: () => void;
  primaryDisabled?: boolean;
  busy?: boolean;
  error?: string | null;
  /**
   * How far along the draft is, `0..1`, from `draftCompletion`. Draws the
   * progress rail above the action in the workspace accent. Omit and no rail is
   * drawn, which is right for a sheet whose record has nothing to measure.
   */
  completion?: number;
  /** Honest copy shown near the action (e.g. a plan-limit note). */
  footerNote?: React.ReactNode;
  'data-testid'?: string;
}

const NARROW_QUERY = CREATOR_SHEET_NARROW_QUERY;

function useNarrowViewport(): boolean {
  const getMatch = (): boolean =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(NARROW_QUERY).matches
      : false;

  const [narrow, setNarrow] = React.useState<boolean>(getMatch);

  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mql = window.matchMedia(NARROW_QUERY);
    const handler = (): void => setNarrow(mql.matches);
    handler();
    mql.addEventListener?.('change', handler);
    return () => mql.removeEventListener?.('change', handler);
  }, []);

  return narrow;
}

export function BlueprintSheet({
  open,
  onClose,
  title,
  accent,
  ariaLabel,
  whyNow,
  composer,
  preview,
  primaryLabel,
  onPrimary,
  primaryDisabled = false,
  busy = false,
  error = null,
  completion,
  footerNote,
  'data-testid': testId = 'blueprint-sheet',
}: BlueprintSheetProps): JSX.Element {
  const narrow = useNarrowViewport();
  const side = narrow ? 'bottom' : 'right';

  return (
    <GlassSheet
      open={open}
      onClose={onClose}
      aria-label={ariaLabel}
      side={side}
      data-testid={testId}
      // The width is not decided here any more. `creatorSheetStyle` is the one
      // answer for every creation sheet, so this one and the Events composer
      // cannot drift into being different objects again. See its header for why
      // the viewport arm leads.
      style={{
        ...creatorSheetStyle(narrow),
        background: 'var(--ml-color-bg-app)',
        backdropFilter: 'none',
        WebkitBackdropFilter: 'none',
      }}
    >
      <div
        {...CREATION_ROOT_PROPS}
        style={{ ...CONTAINER_STYLE, background: 'var(--ml-color-bg-app)' }}
      >
        {/*
          Header and progress ride together at the top and stay there. The rail
          was in the footer, which meant the one signal telling somebody how far
          along they were sat below a composer they had to scroll to reach. It
          is accent-tinted rather than gold, because it belongs to the workspace
          the sheet was opened from: a campaign opened inside a program reads as
          that program end to end.

          The fade underneath is what makes it survive scrolling. Content
          passing beneath a bare sticky bar collides with it; the gradient gives
          the bar an edge to sit on without drawing a hard rule across the sheet.
        */}
        <div style={STICKY_HEAD_STYLE}>
          <header style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span
              style={{ height: '3px', width: '32px', borderRadius: '999px', background: accent }}
            />
            <h2 style={TITLE_STYLE}>{title}</h2>
          </header>

          {typeof completion === 'number' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <div
                role="progressbar"
                aria-label="Draft progress"
                aria-valuenow={percent(completion)}
                aria-valuemin={0}
                aria-valuemax={100}
                data-testid="blueprint-progress"
                style={PROGRESS_TRACK_STYLE}
              >
                <span
                  style={{
                    display: 'block',
                    height: '100%',
                    borderRadius: 'inherit',
                    width: `${percent(completion)}%`,
                    background: accent,
                    transition: 'width 240ms ease',
                  }}
                />
              </div>
              <span
                data-testid="blueprint-progress-percent"
                style={{ ...PERCENT_STYLE, color: accent }}
              >
                {percent(completion)}%
              </span>
            </div>
          ) : null}
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: narrow ? 'column' : 'row',
            gap: '1.15rem',
            alignItems: 'flex-start',
          }}
        >
          <div
            data-testid="blueprint-composer"
            style={{ flex: narrow ? '1 1 auto' : '1.6 1 0', width: '100%', minWidth: 0 }}
          >
            {composer}
          </div>

          <div
            data-testid="blueprint-preview-pane"
            aria-label="Live preview"
            style={{
              // 1.6/1 rather than 1.3/1: the preview is a confidence signal, not
              // a second workspace, and the composer is the thing being operated.
              flex: narrow ? '1 1 auto' : '1 1 0',
              width: '100%',
              minWidth: 0,
              order: narrow ? 2 : 0,
              // Sticky on desktop only. It used to scroll away the moment
              // somebody reached the budget field, which is exactly when a
              // person wants to see what they are making.
              ...(narrow ? {} : { position: 'sticky', top: 0 }),
            }}
          >
            <span style={PREVIEW_LABEL_STYLE}>Preview</span>
            {preview}

            {/*
              Why now sits UNDER the preview, not above the sheet. It used to be
              the first thing on the screen: a row of large number tiles, so a
              new program opened on "3 grant applications" in 2rem type while
              the cover, which is the first decision, was pushed below the fold.
              The facts are context for the thing being made, so they read
              alongside it rather than ahead of it.
            */}
            {whyNow ? (
              <div data-testid="blueprint-why-now" style={{ marginTop: '0.9rem' }}>
                {whyNow}
              </div>
            ) : null}
          </div>
        </div>

        <footer style={FOOTER_STYLE}>
          {error ? (
            <div role="alert" data-testid="blueprint-error" style={ERROR_STYLE}>
              {error}
            </div>
          ) : null}
          {footerNote ? <div style={FOOTER_NOTE_STYLE}>{footerNote}</div> : null}
          {/*
            Accent, not gold. The action that creates a program should be the
            program green; gold is the brand mark, not every workspace's CTA.
            `accentCta` resolves the readable ink for whichever hex arrives.
          */}
          <GlassButton
            tone="accent"
            accentHex={accent}
            size="lg"
            fullWidth
            onClick={onPrimary}
            disabled={primaryDisabled || busy}
            aria-busy={busy}
            data-testid="blueprint-primary"
          >
            {primaryLabel}
          </GlassButton>
        </footer>
      </div>
    </GlassSheet>
  );
}

const CONTAINER_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  // Condensed on 2026-08-13: the vertical rhythm was what pushed the category
  // chips below the fold, so the gaps came down. The same pass took the SIDES
  // to 0.35rem, which was wrong and looked it: every label sat against the
  // panel edge with nothing to breathe into. Tight down the page, generous
  // across it.
  gap: '0.9rem',
  padding: '0.9rem 1.5rem 1.25rem',
};

const TITLE_STYLE: React.CSSProperties = {
  margin: 0,
  fontFamily: typography.serif,
  fontSize: '1.15rem',
  fontWeight: 800,
  color: C.ink,
};

const PREVIEW_LABEL_STYLE: React.CSSProperties = {
  display: 'block',
  marginBottom: '0.5rem',
  fontSize: '0.72rem',
  fontWeight: 700,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
  color: C.muted,
};

/** Clamp a caller-supplied fraction; a bar wider than its track reads as a bug. */
function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

/** The fraction as a whole percent, for both the bar width and the readout. */
function percent(value: number): number {
  return Math.round(clamp01(value) * 100);
}

const STICKY_HEAD_STYLE: React.CSSProperties = {
  position: 'sticky',
  top: 0,
  zIndex: 2,
  display: 'flex',
  flexDirection: 'column',
  gap: '0.55rem',
  // Pulled out to the panel edge so the fade spans the full width, then padded
  // back in so the title still lines up with the composer beneath it.
  margin: '-0.9rem -1.5rem 0',
  padding: '0.9rem 1.5rem 0.7rem',
  background: 'var(--ml-glass-overlay-bg, transparent)',
  backdropFilter: 'blur(12px)',
  WebkitBackdropFilter: 'blur(12px)',
  maskImage: 'linear-gradient(to bottom, #000 74%, transparent 100%)',
  WebkitMaskImage: 'linear-gradient(to bottom, #000 74%, transparent 100%)',
};

const PERCENT_STYLE: React.CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 800,
  fontVariantNumeric: 'tabular-nums',
  minWidth: '2.5rem',
  textAlign: 'right',
};

const PROGRESS_TRACK_STYLE: React.CSSProperties = {
  height: '4px',
  width: '100%',
  borderRadius: '999px',
  background: C.track,
  overflow: 'hidden',
};

const FOOTER_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.75rem',
};

const ERROR_STYLE: React.CSSProperties = {
  padding: '0.75rem 1rem',
  borderRadius: '12px',
  background: C.dangerSoft,
  color: C.danger,
  fontSize: '0.82rem',
  fontWeight: 600,
};

const FOOTER_NOTE_STYLE: React.CSSProperties = {
  fontSize: '0.78rem',
  color: C.muted,
};
