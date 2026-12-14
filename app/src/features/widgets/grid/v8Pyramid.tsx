/**
 * v8 leadership gift pyramid: one centered capsule per tier, widest at the base. Tiers
 * cascade in top down (v8Motion.module.css). A capsule under 34% wide carries its label on
 * the track just past its right edge, so text never wraps or clips inside a narrow tier.
 */
import { NARROW_BAR_PCT } from './v8BarLabels';
import { v8Vars } from './v8Parts';
import motion from './v8Motion.module.css';
import styles from './v8Pyramid.module.css';

export interface V8PyramidTier {
  readonly id?: string;
  /** The tier as it reads: "$25K+". */
  readonly tier: string;
  /** The capsule's width, 0 to 100, as a share of the track. */
  readonly widthPct: number;
  /** "2 of 3 gifts". */
  readonly giftsLabel: string;
  /** "$75K". */
  readonly amountLabel: string;
  /** "Closed", "1 to go". */
  readonly status: string;
  readonly active?: boolean;
}

export function V8Pyramid({ tiers, label }: { tiers: readonly V8PyramidTier[]; label?: string }) {
  return (
    <div
      className={styles.pyramid}
      role={label ? 'img' : undefined}
      aria-label={label}
      data-testid="v8-pyramid"
      data-v8-motion="pyramid"
    >
      {tiers.map((t, idx) => {
        const width = Math.max(4, Math.min(100, t.widthPct));
        const narrow = width < NARROW_BAR_PCT;
        const text = `${t.tier} \u00b7 ${t.amountLabel}`;
        const tierVars = v8Vars({ '--tier-idx': idx });
        const blockCls = t.active ? `${styles.block} ${styles.blockActive}` : styles.block;
        return (
          <div key={t.id ?? `${t.tier}-${idx}`} className={styles.row}>
            <div className={styles.track}>
              <div
                className={`${blockCls} ${motion.tierCascade}`}
                style={{ ...tierVars, width: `${width}%` }}
                data-label-placement={narrow ? 'outside-right' : 'inside'}
                data-stencil-bubble={narrow ? undefined : ''}
              >
                {narrow ? null : text}
              </div>
              {narrow ? (
                <span
                  className={`${motion.ganttAmtOutside} ${motion.labelFade}`}
                  style={{ ...tierVars, left: `calc(${(50 + width / 2).toFixed(2)}% + 6px)` }}
                  data-testid="v8-pyramid-outside-label"
                  data-stencil-bubble=""
                >
                  {text}
                </span>
              ) : null}
            </div>
            <div className={styles.meta} data-stencil-bubble="">
              <span className={styles.gifts}>{t.giftsLabel}</span>
              <span className={styles.status}>{t.status}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
