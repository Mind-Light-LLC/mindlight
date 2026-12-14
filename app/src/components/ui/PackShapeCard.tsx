import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import { customWorkspaceRailVars, workspaceColorById } from '@lib/workspaceVisualIdentity';
import styles from './storePrimitives.module.css';

export type PackShapeKind =
  'funnel' | 'battery' | 'meters' | 'table' | 'bars' | 'sankey' | 'rings' | 'gantt' | 'area';

export type PackShapeVariant = 'thumb' | 'card';

export interface PackShapeCardProps {
  kind: PackShapeKind;
  colorId: string;
  variant: PackShapeVariant;
  title?: string;
  sourceLabel?: string;
  icon?: LucideIcon;
  className?: string;
}

const TABLE_ROWS: ReadonlyArray<readonly [number, number]> = [
  [46, 14],
  [38, 12],
  [52, 16],
];

const BAR_HEIGHTS: readonly number[] = [40, 55, 48, 70, 62, 80, 58, 74, 0, 0];
const METER_WIDTHS: readonly number[] = [72, 48, 60];
const FUNNEL_WIDTHS: readonly number[] = [100, 70, 45];
const GANTT_LANES: ReadonlyArray<readonly [number, number]> = [
  [0, 55],
  [18, 40],
  [36, 50],
];
const BATTERY_SEGMENTS: readonly boolean[] = [true, true, true, false, false];

function renderMark(kind: PackShapeKind) {
  switch (kind) {
    case 'table':
      return (
        <div className={styles.tableMark}>
          {TABLE_ROWS.map(([left, right], index) => (
            <div key={index} className={styles.tableRow}>
              <span className={styles.tableLeft} style={{ width: `${left}%` }} />
              <span className={styles.tableRight} style={{ width: `${right}%` }} />
            </div>
          ))}
        </div>
      );
    case 'bars':
      return (
        <div className={styles.barsMark}>
          {BAR_HEIGHTS.map((height, index) => (
            <span
              key={index}
              className={
                height === 0
                  ? `${styles.barCol} ${styles.barColEmpty}`
                  : index === 3
                    ? `${styles.barCol} ${styles.barColHi}`
                    : styles.barCol
              }
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
      );
    case 'area':
      return (
        <div className={styles.areaMark}>
          <svg
            className={styles.areaSvg}
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            focusable="false"
          >
            <path
              className={styles.areaFill}
              d="M0 78 C12 74 20 70 33 62 C46 54 54 50 66 40 C78 30 88 26 100 18 L100 100 L0 100 Z"
            />
            <path
              className={styles.areaStroke}
              d="M0 78 C12 74 20 70 33 62 C46 54 54 50 66 40 C78 30 88 26 100 18"
            />
          </svg>
        </div>
      );
    case 'meters':
      return (
        <div className={styles.metersMark}>
          {METER_WIDTHS.map((width, index) => (
            <div key={index} className={styles.meterTrack}>
              <div className={styles.meterFill} style={{ width: `${width}%` }} />
            </div>
          ))}
        </div>
      );
    case 'funnel':
      return (
        <div className={styles.funnelMark}>
          {FUNNEL_WIDTHS.map((width, index) => (
            <span
              key={index}
              className={
                index === 2 ? `${styles.funnelBar} ${styles.funnelBarHi}` : styles.funnelBar
              }
              style={{ width: `${width}%` }}
            />
          ))}
        </div>
      );
    case 'sankey':
      return (
        <svg
          className={styles.sankeySvg}
          viewBox="0 0 60 28"
          preserveAspectRatio="none"
          focusable="false"
        >
          <rect x="0" y="2" width="6" height="10" rx="2" className={styles.sankeyNode} />
          <rect x="0" y="16" width="6" height="10" rx="2" className={styles.sankeyNode} />
          <rect x="54" y="2" width="6" height="10" rx="2" className={styles.sankeyNode} />
          <rect x="54" y="16" width="6" height="10" rx="2" className={styles.sankeyNode} />
          <path
            d="M6 4 C24 4 36 4 54 4 L54 11 C36 11 24 11 6 11 Z"
            className={styles.sankeyRibbon}
          />
          <path
            d="M6 17 C24 17 36 17 54 17 L54 24 C36 24 24 24 6 24 Z"
            className={styles.sankeyRibbon}
          />
        </svg>
      );
    case 'rings':
      return (
        <svg className={styles.ringsSvg} viewBox="0 0 36 36" focusable="false">
          <circle cx="18" cy="18" r="14" className={styles.ringTrack} />
          <circle
            cx="18"
            cy="18"
            r="14"
            className={styles.ringArcOuter}
            strokeDasharray="62 88"
            transform="rotate(-90 18 18)"
          />
          <circle cx="18" cy="18" r="9" className={styles.ringTrack} />
          <circle
            cx="18"
            cy="18"
            r="9"
            className={styles.ringArcInner}
            strokeDasharray="25 57"
            transform="rotate(-90 18 18)"
          />
        </svg>
      );
    case 'gantt':
      return (
        <div className={styles.ganttMark}>
          {GANTT_LANES.map(([offset, width], index) => (
            <div key={index} className={styles.ganttLane}>
              <span
                className={
                  index === 1 ? `${styles.ganttBar} ${styles.ganttBarHi}` : styles.ganttBar
                }
                style={{ left: `${offset}%`, width: `${width}%` }}
              />
            </div>
          ))}
        </div>
      );
    case 'battery':
      return (
        <div className={styles.batteryMark}>
          {BATTERY_SEGMENTS.map((filled, index) => (
            <span
              key={index}
              className={filled ? `${styles.batterySeg} ${styles.batterySegOn}` : styles.batterySeg}
            />
          ))}
        </div>
      );
    default: {
      const unhandled: never = kind;
      void unhandled;
      return null;
    }
  }
}

/**
 * Decorative, number-free shape preview of a workspace card face.
 * Renders as a compact 76x40 thumbnail ('thumb') or a mini-card ('card').
 */
export function PackShapeCard({
  kind,
  colorId,
  variant,
  title,
  sourceLabel,
  icon: Icon,
  className,
}: PackShapeCardProps) {
  const color = workspaceColorById(colorId);
  const vars: CSSProperties = {
    ...customWorkspaceRailVars(color.id, false),
    '--sp-deep': color.deepHex,
  } as CSSProperties;

  if (variant === 'thumb') {
    const classes = [styles.shapeThumb, className].filter(Boolean).join(' ');
    return (
      <div
        className={classes}
        style={vars}
        aria-hidden="true"
        data-kind={kind}
        data-variant="thumb"
      >
        {renderMark(kind)}
      </div>
    );
  }

  const classes = [styles.shapeCard, className].filter(Boolean).join(' ');
  return (
    <div className={classes} style={vars} aria-hidden="true" data-kind={kind} data-variant="card">
      {title || Icon ? (
        <div className={styles.shapeCardHead}>
          {Icon ? (
            <span className={styles.shapeCardTile}>
              <Icon size={11} aria-hidden="true" />
            </span>
          ) : null}
          {title ? <span className={styles.shapeCardTitle}>{title}</span> : null}
        </div>
      ) : null}
      <div className={styles.shapeCardBody}>{renderMark(kind)}</div>
      {sourceLabel ? <div className={styles.shapeCardSource}>{sourceLabel}</div> : null}
    </div>
  );
}
