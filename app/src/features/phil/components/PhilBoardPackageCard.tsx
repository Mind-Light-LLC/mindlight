/**
 * PhilBoardPackageCard: the approve -> prepare affordance for a staged
 * `board_package_prepare` (decision, Dishant, 2026-09-23: Phil Board hands
 * people the Report Studio board package, and "build the card").
 *
 * Contract:
 *   - Rendering executes NOTHING. Before approval the card shows the month, the
 *     bank balance and its as-of date, and every missing input, read through the
 *     SAME hooks and cash model the Finance door uses (useBoardPackageInputs).
 *   - A missing input (no bank balance, no transactions in the month, a failed
 *     read, or a month the Studio does not offer) is said plainly and the
 *     approve button stays off. The card never approves into an empty package.
 *   - The explicit click runs the Studio preparer on screen. It saves version 1
 *     as a draft in the Studio. Nothing is sent, published or filed.
 * Own component because the staged card sits at the modularity cap. No `any`,
 * no em dashes.
 */

import React from 'react';
import { BookOpen, Check, AlertCircle, X } from 'lucide-react';
import { useAuthSession } from '@contexts/AuthContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
// Leaf imports, not the finance barrel. Re-exporting these hooks from
// @features/financials pulls them into the finance entry chunk and rollup then
// folds campaigns.js into programs.js, which fails the bundle ratchet.
// eslint-disable-next-line no-restricted-imports -- see the comment above
import {
  boardPackageGaps,
  stagedReportingMonth,
} from '@features/financials/tabs/reporting/board-package/boardPackageGaps';
// eslint-disable-next-line no-restricted-imports -- see the comment above
import { useBoardPackageInputs } from '@features/financials/tabs/reporting/board-package/useBoardPackageInputs';
import { neutralGlass } from '@styles/accentGlass';
import type { StagedBoardPackageAction } from '../runtime/stagedCommitAction';

const loadBoardPackagePreparer = () =>
  // eslint-disable-next-line no-restricted-syntax, no-restricted-imports -- Leaf load so the finance barrel does not absorb the preparer, and the report contract stays off the chat bundle until a package is prepared.
  import('@features/financials/tabs/reporting/board-package/prepareBoardPackage');

export interface PhilBoardPackageCardProps {
  action: StagedBoardPackageAction;
  nonprofitId: string | null | undefined;
  /** False in read-only shared threads: the approve affordance is disabled. */
  allowApprove: boolean;
  /** Test seam for the Studio month list. */
  now?: Date;
  'data-testid'?: string;
}

type Phase =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'rejected' }
  | { kind: 'done'; ok: boolean; text: string; issues: string[] };

const surface: React.CSSProperties = {
  borderRadius: 14,
  background: String(neutralGlass().background),
  border: '1px solid var(--ml-color-border-subtle)',
  marginTop: '0.6rem',
  maxWidth: 480,
  overflow: 'hidden',
};

const muted: React.CSSProperties = {
  fontSize: '0.76rem',
  color: 'var(--ml-color-text-muted)',
  lineHeight: 1.5,
};

function readableDate(iso: string | null): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return new Date(t).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function money(value: number, currency: string | null): string {
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: currency || 'USD',
    maximumFractionDigits: 0,
  });
}

export function PhilBoardPackageCard({
  action,
  nonprofitId,
  allowApprove,
  now,
  'data-testid': testId = 'phil-board-package-card',
}: PhilBoardPackageCardProps) {
  const { nonprofit } = useWorkspaceData();
  const { user } = useAuthSession() as { user?: { id?: unknown } | null };
  const actorId = typeof user?.id === 'string' && user.id.trim() ? user.id : null;
  const inputs = useBoardPackageInputs(nonprofitId);
  const month = React.useMemo(() => stagedReportingMonth(action.monthKey, now), [action, now]);
  const [phase, setPhase] = React.useState<Phase>({ kind: 'idle' });

  const gaps: string[] = [];
  if (!month) {
    gaps.push(
      `${action.monthLabel} is not one of the completed months the board package offers. Ask Phil for a recent month.`,
    );
  }
  if (inputs.state === 'error') gaps.push(inputs.message);
  if (inputs.state === 'ready' && month) gaps.push(...boardPackageGaps(month, inputs.inputs));
  if (!actorId) gaps.push('Sign in again before preparing the package.');

  const cash = inputs.state === 'ready' ? inputs.inputs.cash : null;
  const asOf = readableDate(cash?.asOf ?? null);
  const ready = inputs.state === 'ready' && gaps.length === 0;
  const canApprove = allowApprove && phase.kind === 'idle' && ready;

  const onApprove = async () => {
    if (!canApprove || !month || inputs.state !== 'ready' || !actorId || !nonprofit) return;
    setPhase({ kind: 'working' });
    try {
      const { prepareBoardPackage } = await loadBoardPackagePreparer();
      const result = await prepareBoardPackage({
        nonprofit: nonprofit as Record<string, unknown>,
        actorId,
        month,
        transactions: inputs.inputs.transactions,
        donations: inputs.inputs.donations,
        cash: inputs.inputs.cash,
      });
      setPhase({
        kind: 'done',
        ok: true,
        text: `Prepared the ${month.label} board package as a draft in the Studio. Open Finance > Reporting to review and export it. Nothing was sent.`,
        issues: result.issues,
      });
    } catch (error) {
      setPhase({
        kind: 'done',
        ok: false,
        text:
          error instanceof Error && error.message
            ? error.message
            : 'The board package could not be prepared. Try again from Finance > Reporting.',
        issues: [],
      });
    }
  };

  return (
    <div
      style={surface}
      data-testid={testId}
      data-commit-kind="board_package_prepare"
      data-phase={phase.kind}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          padding: '0.85rem 1rem',
          borderBottom: '1px solid var(--ml-color-border-subtle)',
        }}
      >
        <BookOpen size={17} color="var(--ml-color-accent-gold)" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>
            Board package: {action.monthLabel}
          </div>
          <div style={{ ...muted, fontSize: '0.72rem' }}>Staged for your approval</div>
        </div>
      </div>

      <div style={{ padding: '0.75rem 1rem' }}>
        <div style={muted}>
          Prepares the board package for this month from your recorded transactions, gifts and bank
          balance, and saves it as a draft in the Studio. Nothing is sent or published.
        </div>
        <dl style={{ ...muted, margin: '0.6rem 0 0' }} data-testid="phil-board-package-inputs">
          <div>
            <dt style={{ display: 'inline', fontWeight: 600 }}>Month: </dt>
            <dd style={{ display: 'inline', margin: 0 }}>
              {month
                ? `${month.label} (${month.periodStart} to ${month.periodEnd})`
                : action.monthLabel}
            </dd>
          </div>
          <div>
            <dt style={{ display: 'inline', fontWeight: 600 }}>Bank balance: </dt>
            <dd style={{ display: 'inline', margin: 0 }} data-testid="phil-board-package-cash">
              {inputs.state === 'loading'
                ? 'Reading your accounts'
                : cash && cash.balance !== null
                  ? `${money(cash.balance, cash.currency)}${asOf ? `, as of ${asOf}` : ', as-of date not recorded'}`
                  : 'Not on record'}
            </dd>
          </div>
        </dl>

        {gaps.length > 0 && phase.kind === 'idle' ? (
          <ul
            data-testid="phil-board-package-gaps"
            style={{ ...muted, margin: '0.6rem 0 0', paddingLeft: '1.1rem' }}
          >
            {gaps.map((gap) => (
              <li key={gap}>{gap}</li>
            ))}
          </ul>
        ) : null}

        {phase.kind === 'done' ? (
          <div
            data-testid="phil-board-package-receipt"
            style={{ ...muted, marginTop: '0.7rem', display: 'flex', gap: '0.4rem' }}
          >
            {phase.ok ? (
              <Check size={13} color="var(--ml-color-success)" />
            ) : (
              <AlertCircle size={13} />
            )}
            <span>
              {phase.text}
              {phase.issues.length > 0 ? ` Still open: ${phase.issues.join(' ')}` : ''}
            </span>
          </div>
        ) : null}
        {phase.kind === 'rejected' ? (
          <div style={{ ...muted, marginTop: '0.7rem' }}>Dismissed. Nothing was prepared.</div>
        ) : null}

        {phase.kind === 'idle' || phase.kind === 'working' ? (
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
            <button
              type="button"
              data-testid="phil-board-package-approve"
              disabled={!canApprove}
              onClick={() => void onApprove()}
              style={{
                fontSize: '0.76rem',
                fontWeight: 700,
                padding: '0.4rem 0.85rem',
                borderRadius: 999,
                border: 'none',
                background: canApprove
                  ? 'var(--ml-color-accent-gold)'
                  : 'var(--ml-color-surface-muted)',
                color: canApprove
                  ? 'var(--ml-color-accent-gold-ink)'
                  : 'var(--ml-color-text-muted)',
                cursor: canApprove ? 'pointer' : 'not-allowed',
              }}
            >
              {phase.kind === 'working' ? 'Preparing' : 'Prepare package'}
            </button>
            <button
              type="button"
              data-testid="phil-board-package-reject"
              disabled={phase.kind === 'working'}
              onClick={() => setPhase({ kind: 'rejected' })}
              style={{
                fontSize: '0.76rem',
                padding: '0.4rem 0.85rem',
                borderRadius: 999,
                border: '1px solid var(--ml-color-border-strong)',
                background: 'transparent',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              <X size={12} /> Not now
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
