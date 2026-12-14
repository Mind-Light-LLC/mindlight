import React from 'react';
import { ArrowUpRight, ArrowDownRight, Loader2, type LucideIcon } from 'lucide-react';
import { accentGlass } from '@styles/accentGlass';
import { colors, radius, typography } from '@styles/tokens';

/**
 * The one stat tile: an icon, a title, the number, and the linked detail under it.
 *
 * Seven of these existed. FinancialUI's StatCard, EventComponents' StatCard,
 * the GovernancePanel one, the volunteers one, the campaigns quiet-phase one,
 * IncomeKpiCard, and a KpiCard in this very directory that was exported from the
 * ui barrel and imported by nobody. Five of the seven painted an opaque `#fff`
 * ground, which is why tiles stayed white when the scene went dark.
 *
 * The ground comes from `accentGlass`, and that choice is the point. The glass
 * kit's `--ml-glass-*` variables are defined at bare `:root` AND overridden per
 * scene, so a tile is themed wherever it renders. `--ml-color-surface-card` has
 * no root definition, so its ~92 consumers silently fall back to white outside a
 * `data-scene-native` subtree. Same-looking token, very different failure mode.
 *
 * The prop list is the union of what the seven took, so each feature's tile can
 * become a thin adapter and no call site has to change.
 *
 * ── 2026-08-04: promoted to THE metric primitive ────────────────────────────
 *
 * Founder direction: "whenever you're telling information or showing a metric"
 * it is an icon, a title, and the metric, and it reads the same in every
 * workspace. Four gaps stood between this component and that promise, all
 * closed here without changing what the six existing adapters look like:
 *
 *   1. TYPE RAMP. The four sizes were raw literals (0.78 / 1.6 / 0.7 / 0.72rem),
 *      which `docs/product/design-stencils/00-foundation.md` bans outright
 *      ("no px font sizes", four sizes per screen). They now resolve to the
 *      token scale, mapped to the nearest step so nothing visibly moves:
 *      label -> sm, value -> 3xl, subValue and trend -> xs. Three sizes, one
 *      hierarchy, every workspace.
 *   2. HONEST EMPTY. `value == null` now renders "No data yet" in the muted
 *      style instead of a blank or a fabricated zero. `value={0}` is a real
 *      number and still renders as 0; the check is nullish, never falsy.
 *   3. DENSITY. A KPI strip is the same three parts at a different size, not a
 *      different component. `density="strip"` drops the glass ground and the
 *      padding so a dense row stops being a reason to hand-roll a tenth tile.
 *   4. THEME. The accent fell back to `colors.textSecondary`, a frozen hex that
 *      disappears on the evening ground; it now falls back to the muted text
 *      token, which flips with the scene.
 */

/** Shown when a metric has no data, rather than a blank or a fabricated zero. */
export const EMPTY_METRIC_LABEL = 'No data yet';

export interface StatTileProps {
  icon: LucideIcon;
  /** The title. */
  label: React.ReactNode;
  /** The number. */
  value: React.ReactNode;
  /**
   * What the number counts: "trees", "hrs", "/hr", "%". Rendered at caption size
   * on the value's baseline. Omit for money and bare counts.
   */
  unit?: React.ReactNode;
  /** A quieter line under the value: "Synced just now", "-$2.1k daily average". */
  subValue?: React.ReactNode;
  /**
   * The linked information. Anything interactive that explains where the number
   * came from, e.g. financials' ExplainThis provenance popover.
   */
  detail?: React.ReactNode;
  /** Workspace accent for the icon. Falls back to a neutral, never to a random hue. */
  accent?: string;
  /** Signed percentage; renders with a direction arrow. */
  trend?: number | null;
  /** Needs attention. Recolours the value and the icon, and nothing else. */
  alert?: boolean;
  loading?: boolean;
  onClick?: () => void;
  /**
   * `card` (default) is the padded glass tile. `strip` is the same three parts
   * at KPI-row density: no ground, no padding, icon inline with the title.
   */
  density?: 'card' | 'strip';
  /** Override the honest-empty copy shown when `value` is null. */
  emptyLabel?: string;
  'data-testid'?: string;
}

/**
 * Icon wash, derived from the icon colour itself rather than parsed out of it.
 *
 * This used to parse the accent as a hex and build an rgba, which silently
 * produced `rgba(NaN, NaN, NaN, 0.1)` the moment an accent arrived as a CSS
 * variable. The finance tiles now pass `var(--ml-finance-series-N)` so the ramp
 * can invert per scene, so hex parsing is not just fragile here, it is wrong.
 * color-mix against currentColor works for a hex, a var, or a named colour.
 */
const ICON_WASH = 'color-mix(in srgb, currentColor 12%, transparent)';

/** Muted text token, not the frozen hex: this has to survive the evening scene. */
const MUTED_INK = 'var(--ml-color-text-muted, #64748b)';

export const StatTile = ({
  icon: Icon,
  label,
  value,
  unit,
  subValue,
  detail,
  accent = MUTED_INK,
  trend,
  alert = false,
  loading = false,
  onClick,
  density = 'card',
  emptyLabel = EMPTY_METRIC_LABEL,
  'data-testid': testId,
}: StatTileProps) => {
  const tone = alert ? colors.error : accent;
  const interactive = typeof onClick === 'function';
  const isStrip = density === 'strip';
  // Nullish, never falsy: 0 is a real metric and must render as 0.
  const hasValue = value !== null && value !== undefined;
  /*
   * The dash holds the number's slot; the explanation belongs on the sub-line
   * with every other explanation. A caller that gives no sub-line still gets the
   * empty copy, so "why is this blank" is never answered by a bare glyph.
   */
  // `undefined` means "the caller said nothing", so the empty copy fills in.
  // An explicit `null` means "the caller wants no sub-line", which the compact
  // metric row uses: its provenance lives in the tooltip instead.
  const subLine = subValue === undefined ? (hasValue ? undefined : emptyLabel) : subValue;

  return (
    <div
      data-testid={testId}
      {...(interactive
        ? {
            role: 'button',
            tabIndex: 0,
            onClick,
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            },
          }
        : {})}
      style={{
        ...(isStrip ? {} : accentGlass(accent, 'surface')),
        borderRadius: isStrip ? 0 : radius['2xl'],
        padding: isStrip ? 0 : '0.7rem 0.8rem',
        minWidth: isStrip ? 96 : undefined,
        display: 'flex',
        flexDirection: 'column',
        gap: isStrip ? '0.2rem' : '0.4rem',
        cursor: interactive ? 'pointer' : 'default',
      }}
    >
      {/* Strip density puts the icon inline with the title; the card keeps the
          40px accent plate and gives the trend its own corner. */}
      {isStrip ? null : (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div
            style={{
              width: 26,
              height: 26,
              borderRadius: radius.md,
              background: ICON_WASH,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: tone,
            }}
          >
            {loading ? <Loader2 size={13} aria-label="Loading" /> : <Icon size={13} />}
          </div>
          {typeof trend === 'number' && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.2rem',
                fontSize: typography.xs,
                fontWeight: typography.bold,
                color: trend >= 0 ? colors.success : colors.error,
              }}
            >
              {trend >= 0 ? (
                <ArrowUpRight size={12} aria-hidden />
              ) : (
                <ArrowDownRight size={12} aria-hidden />
              )}
              {Math.abs(trend)}%
            </span>
          )}
        </div>
      )}

      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: typography.sm,
            // A title, not a caption. It was semibold-muted, which made the
            // label and the sub-line read as one paragraph on an empty tile.
            fontWeight: typography.bold,
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            marginBottom: isStrip ? 0 : '0.3rem',
          }}
        >
          {isStrip &&
            (loading ? (
              <Loader2 size={13} aria-label="Loading" style={{ color: tone, flexShrink: 0 }} />
            ) : (
              <Icon size={13} aria-hidden style={{ color: tone, flexShrink: 0 }} />
            ))}
          {label}
        </div>
        {hasValue ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '0.28rem',
              fontSize: isStrip ? typography.lg : typography['2xl'],
              fontWeight: typography.extrabold,
              letterSpacing: typography.tight,
              color: alert ? colors.error : 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            {value}
            {/* The unit is its own element rather than part of the value string,
                so it can sit at caption size on the same baseline. "1,284" is a
                number; "1,284 trees" is a fact, and a caller should not have to
                bake the second one into a template to get it. */}
            {unit ? (
              <span
                style={{
                  fontSize: typography.sm,
                  fontWeight: typography.bold,
                  letterSpacing: 'normal',
                  color: MUTED_INK,
                }}
              >
                {unit}
              </span>
            ) : null}
          </div>
        ) : (
          /*
           * Honest empty: never a fabricated zero, never a blank, and never a
           * sentence where the number goes. An em dash holds the number's slot
           * at the number's size, so a row of tiles keeps one shape whether or
           * not the figures exist. What is missing, and how to fix it, belongs
           * on the sub-line with every other explanation.
           */
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '0.28rem',
              fontSize: isStrip ? typography.lg : typography['2xl'],
              fontWeight: typography.extrabold,
              letterSpacing: typography.tight,
              color: MUTED_INK,
            }}
            aria-label={emptyLabel}
          >
            <span aria-hidden>&mdash;</span>
            {unit ? (
              <span
                style={{
                  fontSize: typography.sm,
                  fontWeight: typography.bold,
                  letterSpacing: 'normal',
                }}
              >
                {unit}
              </span>
            ) : null}
          </div>
        )}
        {subLine != null && (
          <div
            style={{
              fontSize: typography.xs,
              fontWeight: typography.semibold,
              marginTop: '0.25rem',
              color: alert ? colors.error : MUTED_INK,
            }}
          >
            {subLine}
          </div>
        )}
      </div>

      {detail != null && <div>{detail}</div>}
    </div>
  );
};

interface StatTileGridProps {
  children: React.ReactNode;
  columns?: 2 | 3 | 4;
  'aria-label'?: string;
}

export const StatTileGrid = ({
  children,
  columns = 4,
  'aria-label': ariaLabel,
}: StatTileGridProps) => (
  <div
    role="group"
    aria-label={ariaLabel}
    style={{
      display: 'grid',
      gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, 220px), 1fr))`,
      gap: '1rem',
      // columns is the intent; auto-fit is the responsive floor under it.
      maxWidth: columns <= 2 ? '640px' : undefined,
    }}
  >
    {children}
  </div>
);
