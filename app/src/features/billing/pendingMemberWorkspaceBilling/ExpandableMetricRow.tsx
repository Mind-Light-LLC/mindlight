import React from 'react';
import { ChevronRight } from 'lucide-react';

import type { AiryPalette } from './palette';

type Props = {
  sectionId: string;
  openSection: string | null;
  onToggle: (id: string) => void;
  label: string;
  /** Short hint on the right (optional). */
  summary?: string;
  /** Shown only when the row is expanded. */
  blurb?: string;
  detail?: string;
  /**
   * One line under the meter, visible COLLAPSED as well as expanded.
   *
   * `detail` and `blurb` both live behind the expand, which is right for context a
   * reader goes looking for and wrong for the one fact that changes what they do today.
   * The Phil capacity row needs its reset date at a glance: telling someone they are
   * nearly out, and hiding when it comes back behind a disclosure triangle, is the half
   * of the message that is actually actionable.
   */
  caption?: string;
  expandedContent?: React.ReactNode;
  palette: AiryPalette;
  /** Slim progress strip; use `whenCollapsed` to hide until expanded (title-only rows). */
  inlineMeter?: React.ReactNode;
  inlineMeterWhen?: 'always' | 'expanded';
};

export function ExpandableMetricRow({
  sectionId,
  openSection,
  onToggle,
  label,
  summary,
  blurb,
  detail,
  caption,
  expandedContent,
  palette,
  inlineMeter,
  inlineMeterWhen = 'always',
}: Props) {
  const open = openSection === sectionId;
  const showMeterUnderHeader = inlineMeter && inlineMeterWhen === 'always';
  const showMeterInExpanded = inlineMeter && inlineMeterWhen === 'expanded' && open;
  return (
    <div
      style={{
        marginBottom: 8,
        borderRadius: 12,
        background: palette.wrapBg,
        border: palette.border,
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
        overflow: 'hidden',
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`pending-metric-${sectionId}`}
        id={`pending-metric-trigger-${sectionId}`}
        onClick={() => onToggle(sectionId)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '8px 10px',
          margin: 0,
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          textAlign: 'left',
          fontFamily: 'inherit',
          transition: 'background 0.15s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = palette.hoverBg;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent';
        }}
      >
        <ChevronRight
          size={15}
          aria-hidden
          style={{
            flexShrink: 0,
            color: palette.chevron,
            transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s ease',
          }}
        />
        <span
          style={{
            flex: 1,
            fontSize: '0.72rem',
            fontWeight: 700,
            color: palette.labelColor,
            minWidth: 0,
            lineHeight: 1.35,
          }}
        >
          {label}
        </span>
        {summary ? (
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              color: palette.summaryColor,
              fontVariantNumeric: 'tabular-nums',
              textAlign: 'right',
              flexShrink: 0,
              maxWidth: '52%',
            }}
          >
            {summary}
          </span>
        ) : null}
      </button>
      {showMeterUnderHeader ? (
        <div
          style={{
            padding: '0 10px 8px 31px',
          }}
        >
          {inlineMeter}
        </div>
      ) : null}
      {caption ? (
        <div
          style={{
            padding: '0 10px 10px 31px',
            fontSize: '0.7rem',
            lineHeight: 1.5,
            color: palette.detailColor,
          }}
        >
          {caption}
        </div>
      ) : null}
      {open ? (
        <div
          id={`pending-metric-${sectionId}`}
          role="region"
          aria-labelledby={`pending-metric-trigger-${sectionId}`}
          style={{
            padding: '4px 12px 12px 34px',
            fontSize: '0.68rem',
            lineHeight: 1.55,
            color: palette.detailColor,
            background: palette.expandedBg,
            borderTop: '1px solid rgba(255,255,255,0.5)',
          }}
        >
          {blurb ? <p style={{ margin: '0 0 8px' }}>{blurb}</p> : null}
          {showMeterInExpanded ? <div style={{ marginBottom: 8 }}>{inlineMeter}</div> : null}
          {detail ? <p style={{ margin: '0 0 8px' }}>{detail}</p> : null}
          {expandedContent}
        </div>
      ) : null}
    </div>
  );
}
