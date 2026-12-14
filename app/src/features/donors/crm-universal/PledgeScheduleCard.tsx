import React, { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, FileCheck2 } from 'lucide-react';
import { Badge, type BadgeProps } from '@components/ui';
import { GlassButton, GlassCard, GlassListRow } from '@components/ui/glass';
import { SurfaceState } from '@components/ui/SurfaceState';
import type {
  CrmPledgeInstallmentRow,
  CrmPledgeInstallmentStatus,
  CrmPledgeStatus,
  CrmPledgeWithInstallments,
} from '@api/domains/donors/crmUniversalApi';
import { DONORS_ACCENT } from '../donorsAccent';
import {
  formatCurrencyOrNotRecorded,
  formatDateOrNotRecorded,
  formatTextOrNotRecorded,
  INSTALLMENT_STATUS_LABELS,
  PLEDGE_STATUS_LABELS,
  RESTRICTION_TYPE_LABELS,
} from './crmUniversalFormat';
import styles from './crmUniversal.module.css';

export interface PledgeScheduleCardProps {
  pledge: CrmPledgeWithInstallments | null;
  donorLabel?: string | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onRecordPayment?: (installment: CrmPledgeInstallmentRow) => Promise<void> | void;
}

function pledgeBadgeVariant(status: CrmPledgeStatus): BadgeProps['variant'] {
  switch (status) {
    case 'fulfilled':
      return 'success';
    case 'active':
    case 'partially_fulfilled':
      return 'info';
    case 'written_off':
    case 'cancelled':
      return 'danger';
    default:
      return 'neutral';
  }
}

function installmentBadgeVariant(status: CrmPledgeInstallmentStatus): BadgeProps['variant'] {
  switch (status) {
    case 'paid':
      return 'success';
    case 'overdue':
    case 'written_off':
    case 'cancelled':
      return 'danger';
    case 'due':
    case 'partially_paid':
      return 'warning';
    default:
      return 'neutral';
  }
}

/**
 * Displays a donor or institutional pledge commitment with tabular totals,
 * fulfillment progress, and installment-level payment recording.
 */
export function PledgeScheduleCard({
  pledge,
  donorLabel,
  loading = false,
  error = null,
  onRetry,
  onRecordPayment,
}: PledgeScheduleCardProps): JSX.Element {
  const [busyInstallmentId, setBusyInstallmentId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const summary = useMemo(() => {
    if (!pledge) return null;
    const activeLines = pledge.installments.filter(
      (line) => !line.deleted_at && line.status !== 'cancelled' && line.status !== 'written_off',
    );
    const paidTotal = activeLines.reduce((sum, line) => sum + (Number(line.paid_amount) || 0), 0);
    const totalCommitted = Number(pledge.total_amount);
    const remaining = Number.isFinite(totalCommitted)
      ? Math.max(totalCommitted - paidTotal, 0)
      : null;
    const pct =
      Number.isFinite(totalCommitted) && totalCommitted > 0
        ? Math.min(Math.round((paidTotal / totalCommitted) * 100), 100)
        : 0;
    return { paidTotal, remaining, pct, activeCount: activeLines.length };
  }, [pledge]);

  const handlePay = async (installment: CrmPledgeInstallmentRow) => {
    if (!onRecordPayment) return;
    setActionError(null);
    setBusyInstallmentId(installment.id);
    try {
      await onRecordPayment(installment);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not record payment.');
    } finally {
      setBusyInstallmentId(null);
    }
  };

  return (
    <GlassCard accent={DONORS_ACCENT} className={styles.panel} data-testid="pledge-schedule-card">
      {loading ? (
        <SurfaceState state="loading" shape="rows" lines={3} label="Loading pledge schedule" />
      ) : error ? (
        <SurfaceState
          state="error"
          title="Could not load pledge schedule"
          message={error}
          retry={onRetry}
          retryLabel="Try again"
        />
      ) : !pledge || !summary ? (
        <SurfaceState
          state="empty"
          icon={CalendarClock}
          title="No pledge selected"
          description="Select a pledge commitment to review its installment schedule and fulfillment balance."
          size="card"
        />
      ) : (
        <>
          <div className={styles.headerRow}>
            <div className={styles.titleBlock}>
              <h2 className={styles.heading}>
                {formatTextOrNotRecorded(pledge.pledge_title || donorLabel)}
              </h2>
              <p className={styles.subtitle}>
                Fund: {formatTextOrNotRecorded(pledge.fund_name)} · Campaign:{' '}
                {formatTextOrNotRecorded(pledge.campaign_name)} ·{' '}
                {RESTRICTION_TYPE_LABELS[pledge.restriction_type]}
              </p>
            </div>
            <div className={styles.creditBadgeGroup}>
              <Badge variant={pledgeBadgeVariant(pledge.status)} size="sm">
                {PLEDGE_STATUS_LABELS[pledge.status]}
              </Badge>
              {pledge.is_conditional && (
                <Badge variant="warning" size="sm">
                  Conditional pledge
                </Badge>
              )}
            </div>
          </div>

          <div className={styles.kpiStrip}>
            <div className={styles.kpiCell}>
              <span className={styles.kpiLabel}>Committed</span>
              <span className={styles.kpiValue}>
                {formatCurrencyOrNotRecorded(pledge.total_amount, pledge.currency)}
              </span>
            </div>
            <div className={styles.kpiCell}>
              <span className={styles.kpiLabel}>Received</span>
              <span className={styles.kpiValue}>
                {formatCurrencyOrNotRecorded(summary.paidTotal, pledge.currency)}
              </span>
            </div>
            <div className={styles.kpiCell}>
              <span className={styles.kpiLabel}>Remaining balance</span>
              <span className={styles.kpiValue}>
                {formatCurrencyOrNotRecorded(summary.remaining, pledge.currency)}
              </span>
            </div>
            <div className={styles.kpiCell}>
              <span className={styles.kpiLabel}>Expected fulfillment</span>
              <span className={styles.kpiValue}>
                {formatDateOrNotRecorded(pledge.expected_fulfillment_date)}
              </span>
            </div>
          </div>

          <div>
            <div className={styles.metaRow}>
              <span className={styles.tabular}>{summary.pct}% fulfilled</span>
              <span>· Pledged on {formatDateOrNotRecorded(pledge.pledged_date)}</span>
            </div>
            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-valuenow={summary.pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Pledge fulfillment progress"
            >
              <div
                className={styles.progressFill}
                style={{ transform: `scaleX(${summary.pct / 100})`, transformOrigin: 'left' }}
              />
            </div>
          </div>

          {actionError && (
            <div role="alert" className={styles.errorBanner}>
              {actionError}
            </div>
          )}

          {pledge.installments.length === 0 ? (
            <SurfaceState
              state="empty"
              icon={CalendarClock}
              title="No installments scheduled"
              description="Add scheduled installment dates to track payments against this commitment."
              size="card"
            />
          ) : (
            <div className={styles.listStack}>
              {pledge.installments.map((line) => {
                const canPay =
                  Boolean(onRecordPayment) &&
                  line.status !== 'paid' &&
                  line.status !== 'cancelled' &&
                  line.status !== 'written_off';
                const isBusy = busyInstallmentId === line.id;
                return (
                  <GlassListRow
                    key={line.id}
                    dense
                    leading={
                      line.status === 'paid' ? (
                        <CheckCircle2 size={15} aria-hidden />
                      ) : (
                        <CalendarClock size={15} aria-hidden />
                      )
                    }
                    title={
                      <span className={styles.tabular}>
                        Installment {line.sequence_number} · Due{' '}
                        {formatDateOrNotRecorded(line.due_date)}
                      </span>
                    }
                    subtitle={
                      <span className={styles.metaRow}>
                        <Badge variant={installmentBadgeVariant(line.status)} size="xs">
                          {INSTALLMENT_STATUS_LABELS[line.status]}
                        </Badge>
                        <span className={styles.tabular}>
                          Paid {formatCurrencyOrNotRecorded(line.paid_amount, pledge.currency)} of{' '}
                          {formatCurrencyOrNotRecorded(line.scheduled_amount, pledge.currency)}
                        </span>
                        {line.matched_donation_id && (
                          <Badge variant="info" size="xs" icon={FileCheck2}>
                            Matched gift
                          </Badge>
                        )}
                      </span>
                    }
                    trailing={
                      canPay ? (
                        <GlassButton
                          size="sm"
                          tone="clear"
                          disabled={isBusy}
                          onClick={() => handlePay(line)}
                        >
                          {isBusy ? 'Saving...' : 'Record payment'}
                        </GlassButton>
                      ) : null
                    }
                    data-testid={`pledge-installment-${line.id}`}
                  />
                );
              })}
            </div>
          )}
        </>
      )}
    </GlassCard>
  );
}
