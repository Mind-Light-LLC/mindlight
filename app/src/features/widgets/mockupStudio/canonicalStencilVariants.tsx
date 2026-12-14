/**
 * Shared budget summary band and stencils 03 Schedule, 04 Compliance,
 * 05 Dossier, 06 Guided Flow, and 07 Audit Stream (`DR-012`, zero Tailwind).
 */
import React from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { useToast } from '@components/ui/Toast';
import { ink, line, radius, tint, typography } from '@styles/tokens';
import { pageAccent } from '../grid/CardFrame';
import v8Chrome from '../grid/v8Chrome.module.css';
import gridStyles from '../stakeholderGrid/stakeholderGrid.module.css';
import inspStyles from '../stakeholderGrid/stakeholderInspector.module.css';
import type { CanonicalStencilSpec } from './canonicalStencilTypes';

/** Preview stat tiles shown inline on a mockup stencil card; full rows appear in the popup. */
const STENCIL_SECONDARY_PREVIEW_CAP = 3;

export function BudgetSummaryBand({
  spec,
}: {
  readonly spec: CanonicalStencilSpec;
}): React.ReactElement {
  const accent = pageAccent(spec.page);
  const hiddenSecondaryCount = spec.secondary.length - STENCIL_SECONDARY_PREVIEW_CAP;
  return (
    <div
      data-testid="canonical-budget-band"
      style={{
        display: 'grid',
        gap: '0.75rem',
        padding: '0.85rem 1rem',
        marginBottom: '0.85rem',
        borderRadius: radius.lg,
        border: `1px solid ${line.base}`,
        background: tint(accent, 0.05),
        fontFamily: typography.family,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.65rem',
        }}
      >
        <div>
          <div
            className={inspStyles.tabularNums}
            style={{
              fontFamily: typography.serif,
              fontSize: typography['2xl'],
              fontWeight: 700,
              lineHeight: 1.15,
            }}
          >
            {spec.primary.figure}
          </div>
          <div style={{ fontSize: typography.xs, color: ink[600], marginTop: 2 }}>
            {spec.primary.label}
          </div>
        </div>
        <span
          className={inspStyles.authorityBadge}
          data-authority={spec.primary.warn ? undefined : 'approve'}
        >
          {spec.primary.status}
        </span>
      </div>

      {spec.secondary.length > 0 ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: '0.5rem',
          }}
        >
          {spec.secondary.slice(0, STENCIL_SECONDARY_PREVIEW_CAP).map((item) => (
            <div
              key={item.label}
              style={{
                padding: '0.5rem 0.7rem',
                borderRadius: radius.md,
                border: `1px solid ${line.base}`,
                background: 'var(--ml-color-surface-card)',
              }}
            >
              <div style={{ fontSize: typography.xs, color: ink[500] }}>{item.label}</div>
              <div
                className={inspStyles.tabularNums}
                style={{ fontSize: typography.sm, fontWeight: 700, marginTop: 2 }}
              >
                {item.value}
              </div>
            </div>
          ))}
          {hiddenSecondaryCount > 0 ? (
            <div
              data-testid="canonical-budget-band-overflow"
              style={{
                display: 'flex',
                alignItems: 'center',
                fontSize: typography.xs,
                color: ink[500],
              }}
            >
              +{hiddenSecondaryCount} more
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function CanonicalSecondaryStencilView({
  spec,
  readOnly,
}: {
  readonly spec: CanonicalStencilSpec;
  readonly readOnly: boolean;
}): React.ReactElement | null {
  const toast = useToast();
  const accent = pageAccent(spec.page);

  if (spec.stencil === 'schedule') {
    return (
      <section className={inspStyles.pdfSheet}>
        {(spec.lanes ?? []).map((lane) => (
          <div key={lane.label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className={inspStyles.pdfHeader}>
              <strong style={{ fontSize: typography.xs }}>{lane.label}</strong>
              <span className={inspStyles.authorityBadge}>{lane.badge}</span>
            </div>
            <div
              style={{
                height: 9,
                borderRadius: radius.full,
                background: tint(accent, 0.14),
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${Math.min(100, Math.max(4, lane.pct))}%`,
                  height: '100%',
                  borderRadius: radius.full,
                  background: accent,
                }}
              />
            </div>
          </div>
        ))}
      </section>
    );
  }

  if (spec.stencil === 'compliance') {
    return (
      <section className={inspStyles.pdfSheet}>
        {(spec.checks ?? []).map((chk) => (
          <div key={chk.title} className={inspStyles.pdfScheduleRow}>
            <div>
              <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck size={14} aria-hidden="true" />
                <span>{chk.title}</span>
              </div>
              <div style={{ fontSize: typography.xs, color: ink[600], marginTop: 2 }}>
                {chk.detail}
              </div>
            </div>
            <span className={inspStyles.authorityBadge} data-authority="approve">
              {chk.status}
            </span>
          </div>
        ))}
      </section>
    );
  }

  if (spec.stencil === 'dossier') {
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '0.6rem',
        }}
      >
        {(spec.assertions ?? []).map((item) => (
          <section key={item.label} className={inspStyles.pdfSheet}>
            <div className={inspStyles.pdfHeader}>
              <span style={{ fontSize: typography.xs, color: ink[600] }}>{item.label}</span>
              <span className={gridStyles.roleTag}>{item.cite}</span>
            </div>
            <strong className={inspStyles.tabularNums} style={{ fontSize: typography.sm }}>
              {item.value}
            </strong>
          </section>
        ))}
      </div>
    );
  }

  if (spec.stencil === 'flow') {
    return (
      <section className={inspStyles.pdfSheet}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          {(spec.steps ?? ['1. Source', '2. Deduplicate', '3. Review Diff', '4. Receipt']).map(
            (st, idx) => (
              <span
                key={st}
                className={idx === 2 ? inspStyles.authorityBadge : gridStyles.roleTag}
                data-authority={idx === 2 ? 'approve' : undefined}
              >
                {st}
              </span>
            ),
          )}
        </div>
        <div className={inspStyles.pdfHeader} style={{ marginTop: '0.35rem' }}>
          <div>
            <h4 className={inspStyles.pdfTitle}>
              {spec.flowSummary ?? 'Editable preview ready for confirmation'}
            </h4>
            <span style={{ fontSize: typography.xs, color: ink[600] }}>
              {spec.flowDetail ?? 'Nothing persists until confirmed by a named operator.'}
            </span>
          </div>
          {!readOnly ? (
            <button
              type="button"
              className={`${v8Chrome.v8Btn} ${v8Chrome.v8BtnSm} ${v8Chrome.v8BtnPri}`}
              onClick={() => toast.success('Confirmed intake rows and wrote audit receipt.')}
            >
              {spec.flowCta ?? 'Confirm & Persist'}
            </button>
          ) : null}
        </div>
      </section>
    );
  }

  if (spec.stencil === 'stream') {
    return (
      <section className={inspStyles.pdfSheet}>
        {(spec.events ?? []).map((ev) => (
          <div key={`${ev.title}-${ev.when}`} className={inspStyles.pdfScheduleRow}>
            <div>
              <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={14} aria-hidden="true" />
                <span>{ev.title}</span>
              </div>
              <div style={{ fontSize: typography.xs, color: ink[600], marginTop: 2 }}>
                {ev.detail}
              </div>
            </div>
            <span className={`${gridStyles.roleTag} ${inspStyles.tabularNums}`}>{ev.when}</span>
          </div>
        ))}
      </section>
    );
  }

  return null;
}
