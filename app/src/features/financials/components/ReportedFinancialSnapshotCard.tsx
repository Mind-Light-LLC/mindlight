/**
 * Addepar-style Reported Financial Snapshot banner/card for Finances.
 *
 * Surfaces provenance-verified statement figures (`financial_statement_fy*` in
 * `public.org_assertions`) when live QuickBooks / ledger `trial_balance_lines`
 * are empty, with a clickable quote and page provenance popover and Functional
 * Expense split (Program vs Management & General vs Fundraising %).
 *
 * Uses `<section>` rather than `<article>` so card-grid article queries stay isolated.
 * No `any`, no dashes in prose.
 */

import { useEffect, useId, useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import type { ReportedFinancialSnapshot } from '../utils/reportedFinancialSnapshotModel';
import styles from './reportedFinancialSnapshot.module.css';

export interface ReportedFinancialSnapshotCardProps {
  snapshots: readonly ReportedFinancialSnapshot[];
}

function fmtUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'Not reported';
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.round(Math.abs(value)).toLocaleString('en-US')}`;
}

export default function ReportedFinancialSnapshotCard({
  snapshots,
}: ReportedFinancialSnapshotCardProps) {
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [provenanceOpen, setProvenanceOpen] = useState(false);
  const popoverId = useId();

  useEffect(() => {
    if (!provenanceOpen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProvenanceOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [provenanceOpen]);

  if (snapshots.length === 0) return null;

  const active =
    (selectedYear !== null ? snapshots.find((s) => s.fiscalYear === selectedYear) : undefined) ??
    snapshots[0];

  const split = active.functionalSplit;
  const netSub =
    active.netAssetsWithoutRestrictions !== null || active.netAssetsWithRestrictions !== null
      ? `Unrestricted ${fmtUsd(active.netAssetsWithoutRestrictions)} · Restricted ${fmtUsd(active.netAssetsWithRestrictions)}`
      : active.totalAssets !== null
        ? `Assets ${fmtUsd(active.totalAssets)}`
        : null;

  const cashSub =
    active.contractsReceivableNet !== null
      ? `Receivables (net): ${fmtUsd(active.contractsReceivableNet)}`
      : null;

  const surplus = active.totalExpenses !== null ? active.totalRevenue - active.totalExpenses : null;

  return (
    <section
      className={styles.banner}
      aria-label="Reported financial snapshot"
      data-testid="reported-financial-snapshot"
    >
      <div className={styles.topRow}>
        <div className={styles.titleGroup}>
          <div className={styles.eyebrowRow}>
            <span className={styles.eyebrow}>Reported Financial Snapshot</span>
            <span className={styles.basisPill}>Approved Filing · Separate from Live Bank Feed</span>
          </div>
          <h3 className={styles.headline}>{active.headerBadge}</h3>
          {active.auditorOrPreparer ? (
            <span className={styles.preparer}>
              Prepared or audited by {active.auditorOrPreparer} · FY{active.fiscalYear}
            </span>
          ) : (
            <span className={styles.preparer}>Fiscal Year {active.fiscalYear}</span>
          )}
        </div>

        <div className={styles.controls}>
          {snapshots.length > 1 ? (
            <div className={styles.yearGroup} role="group" aria-label="Reported fiscal year">
              {snapshots.map((snap) => {
                const isSelected = snap.fiscalYear === active.fiscalYear;
                return (
                  <button
                    key={snap.fiscalYear}
                    type="button"
                    aria-pressed={isSelected}
                    className={
                      isSelected ? `${styles.yearBtn} ${styles.yearBtnActive}` : styles.yearBtn
                    }
                    onClick={() => {
                      setSelectedYear(snap.fiscalYear);
                      setProvenanceOpen(false);
                    }}
                  >
                    FY{snap.fiscalYear}
                  </button>
                );
              })}
            </div>
          ) : null}

          <button
            type="button"
            className={styles.provenanceBtn}
            aria-expanded={provenanceOpen}
            aria-controls={popoverId}
            onClick={() => setProvenanceOpen((open) => !open)}
          >
            <FileCheck2 size={14} aria-hidden="true" />
            <span>
              {active.sourceLocation ? `Provenance · ${active.sourceLocation}` : 'View Provenance'}
            </span>
          </button>
        </div>
      </div>

      {provenanceOpen ? (
        <div
          id={popoverId}
          role="region"
          aria-label="Statement provenance citation"
          className={styles.popover}
        >
          {active.evidenceQuote ? (
            <blockquote className={styles.quote}>&ldquo;{active.evidenceQuote}&rdquo;</blockquote>
          ) : (
            <p className={styles.popoverMeta}>No verbatim excerpt attached to this assertion.</p>
          )}
          <p className={styles.popoverMeta}>
            <strong>Citation:</strong> {active.sourceKindLabel} (FY{active.fiscalYear}
            {active.sourceLocation ? `, ${active.sourceLocation}` : ''})
            {active.auditorOrPreparer ? ` · ${active.auditorOrPreparer}` : ''}
          </p>
          <p className={styles.popoverMeta}>
            Reported as of {active.asOfLabel} from your approved organizational record. Live bank
            and ledger trial balances remain separate until accounting periods are synced.
          </p>
        </div>
      ) : null}

      <div className={styles.metricsGrid}>
        <div className={styles.metricCell}>
          <span className={styles.metricLabel}>Total Revenue</span>
          <span className={styles.metricValue}>{fmtUsd(active.totalRevenue)}</span>
          {surplus !== null ? (
            <span className={styles.metricSub}>
              Change in net assets: {surplus >= 0 ? '+' : ''}
              {fmtUsd(surplus)}
            </span>
          ) : null}
        </div>

        <div className={styles.metricCell}>
          <span className={styles.metricLabel}>Cash &amp; Equivalents</span>
          <span className={styles.metricValue}>{fmtUsd(active.cashAndEquivalents)}</span>
          {cashSub ? <span className={styles.metricSub}>{cashSub}</span> : null}
        </div>

        <div className={styles.metricCell}>
          <span className={styles.metricLabel}>Total Expenses</span>
          <span className={styles.metricValue}>{fmtUsd(active.totalExpenses)}</span>
          {split ? (
            <span className={styles.metricSub}>{split.programPct}% Program Services</span>
          ) : null}
        </div>

        <div className={styles.metricCell}>
          <span className={styles.metricLabel}>Total Net Assets</span>
          <span className={styles.metricValue}>{fmtUsd(active.totalNetAssets)}</span>
          {netSub ? <span className={styles.metricSub}>{netSub}</span> : null}
        </div>
      </div>

      {split ? (
        <div className={styles.functionalWrap}>
          <div className={styles.functionalHeader}>
            <span>Functional Expense Split (Form 990 / ASC 958)</span>
            <span>Basis: {fmtUsd(split.basisTotal)}</span>
          </div>
          <div
            className={styles.barTrack}
            role="img"
            aria-label="Functional expense allocation bar"
          >
            <div className={styles.segProgram} style={{ width: `${split.programPct}%` }} />
            <div className={styles.segMgmt} style={{ width: `${split.managementGeneralPct}%` }} />
            <div className={styles.segFundraising} style={{ width: `${split.fundraisingPct}%` }} />
          </div>
          <div className={styles.legendRow}>
            <span className={styles.legendItem}>
              <i className={`${styles.swatch} ${styles.segProgram}`} aria-hidden="true" />
              Program: <strong>{split.programPct}%</strong> ({fmtUsd(split.programAmount)})
            </span>
            <span className={styles.legendItem}>
              <i className={`${styles.swatch} ${styles.segMgmt}`} aria-hidden="true" />
              M&amp;G: <strong>{split.managementGeneralPct}%</strong> (
              {fmtUsd(split.managementGeneralAmount)})
            </span>
            <span className={styles.legendItem}>
              <i className={`${styles.swatch} ${styles.segFundraising}`} aria-hidden="true" />
              Fundraising: <strong>{split.fundraisingPct}%</strong> (
              {fmtUsd(split.fundraisingAmount)})
            </span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
