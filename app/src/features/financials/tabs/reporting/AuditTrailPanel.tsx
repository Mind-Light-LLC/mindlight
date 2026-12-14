import React from 'react';
import { financeAuditApi, FINANCE_AUDITED_TABLES } from '@api';
import type { FinanceAuditReceipt, FinanceAuditedTable } from '@api';
import { SurfaceState } from '@components/ui/SurfaceState';
import { GlassButton } from '@components/ui/glass';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { Surface } from '../../components/FinancialUI';
import DatePicker from '@components/ui/DatePicker';
import { Field, SelectField } from '../income/income-channels/recordIncomeFields';
import { TABLE_LABELS, toAuditTrailEntry, type AuditTrailEntry } from './financeAuditModel';

/**
 * The finance audit trail, on screen.
 *
 * Every insert, update and delete on the seven audited finance tables is
 * written by a database trigger into `audit_logs` (migration 20260910200630),
 * before and after images included, private fields stripped. Until this panel
 * nothing read those rows back, so "immutable audit trail" was true in the
 * database and invisible to the people it is for. This is read-only on purpose:
 * no export yet, no edit ever.
 */

type Load =
  | { status: 'loading'; receipts: FinanceAuditReceipt[] }
  | { status: 'ready'; receipts: FinanceAuditReceipt[] }
  | { status: 'error'; receipts: FinanceAuditReceipt[]; message: string };

type TeamMember = { profile_id?: unknown; user_id?: unknown; full_name?: unknown; name?: unknown };

/** The team list is untyped at the context; read a name only where one is a string. */
export function nameFromTeam(team: unknown, userId: string): string | null {
  if (!Array.isArray(team)) return null;
  const member = (team as TeamMember[]).find(
    (m) => m?.profile_id === userId || m?.user_id === userId,
  );
  if (!member) return null;
  if (typeof member.full_name === 'string' && member.full_name.trim()) return member.full_name;
  if (typeof member.name === 'string' && member.name.trim()) return member.name;
  return null;
}

const TABLE_OPTIONS = FINANCE_AUDITED_TABLES.map((table) => ({
  value: table,
  label: TABLE_LABELS[table],
}));

const isAuditedTable = (value: string): value is FinanceAuditedTable =>
  (FINANCE_AUDITED_TABLES as readonly string[]).includes(value);

const when = (iso: string): string => {
  const date = new Date(iso);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : iso;
};

export default function AuditTrailPanel({ nonprofitId }: { nonprofitId?: string | null }) {
  const { team } = useWorkspaceData();
  const [table, setTable] = React.useState<'' | FinanceAuditedTable>('');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [reload, setReload] = React.useState(0);
  const [load, setLoad] = React.useState<Load>({ status: 'loading', receipts: [] });

  React.useEffect(() => {
    let cancelled = false;
    if (!nonprofitId) {
      setLoad({ status: 'ready', receipts: [] });
      return () => {
        cancelled = true;
      };
    }
    setLoad((current) => ({ status: 'loading', receipts: current.receipts }));
    void financeAuditApi
      .list({ nonprofitId, table: table || null, from: from || null, to: to || null })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) {
          setLoad({
            status: 'error',
            receipts: [],
            message: error?.message ?? 'The audit trail could not be read.',
          });
          return;
        }
        setLoad({ status: 'ready', receipts: data });
      });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, table, from, to, reload]);

  const resolveActor = React.useCallback((userId: string) => nameFromTeam(team, userId), [team]);
  const entries = React.useMemo<AuditTrailEntry[]>(
    () => load.receipts.map((receipt) => toAuditTrailEntry(receipt, resolveActor)),
    [load.receipts, resolveActor],
  );

  return (
    <Surface padding="1rem 1.2rem">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h3 className="text-primary m-0" style={{ fontSize: '1rem' }}>
            Audit trail
          </h3>
          <p className="text-secondary text-sm" style={{ maxWidth: '64ch' }}>
            Every change to an invoice, expense request, payroll allocation, fund, transaction,
            budget or budget line, written by the database as it happened. These receipts cannot be
            edited or deleted, by anyone.
          </p>
        </div>
        <GlassButton tone="clear" size="sm" onClick={() => setReload((n) => n + 1)}>
          Refresh
        </GlassButton>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))',
          gap: '0.75rem',
          marginTop: '0.9rem',
        }}
      >
        <SelectField
          id="audit-trail-table"
          label="Table"
          value={table}
          onChange={(value) => setTable(isAuditedTable(value) ? value : '')}
          options={TABLE_OPTIONS}
          placeholder="Every table"
        />
        <Field id="audit-trail-from" label="From">
          <DatePicker id="audit-trail-from" aria-label="From" value={from} onChange={setFrom} />
        </Field>
        <Field id="audit-trail-to" label="To">
          <DatePicker id="audit-trail-to" aria-label="To" value={to} onChange={setTo} />
        </Field>
      </div>

      <div style={{ marginTop: '1rem' }}>
        {load.status === 'loading' && entries.length === 0 ? (
          <SurfaceState state="loading" shape="body" label="Loading the audit trail" />
        ) : null}
        {load.status === 'error' ? (
          <SurfaceState
            state="error"
            title="The audit trail could not be read"
            message={load.message}
            retry={() => setReload((n) => n + 1)}
            retryLabel="Retry"
          />
        ) : null}
        {load.status === 'ready' && entries.length === 0 ? (
          <SurfaceState
            state="empty"
            title="No finance changes recorded"
            description="Nothing was recorded for this organization in this range, or your role cannot read receipts. Organization admins can."
          />
        ) : null}
        {entries.length > 0 ? (
          <ul
            style={{ listStyle: 'none', padding: 0, margin: 0 }}
            aria-busy={load.status === 'loading'}
          >
            {entries.map((entry) => (
              <li
                key={entry.id}
                style={{
                  padding: '0.8rem 0',
                  borderTop: '1px solid var(--ml-color-border-subtle)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.4rem 1rem',
                    alignItems: 'baseline',
                  }}
                >
                  <time
                    dateTime={entry.at}
                    className="text-secondary text-sm"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {when(entry.at)}
                  </time>
                  <strong className="text-primary">{entry.actor}</strong>
                  <span className="text-secondary text-sm">
                    {entry.actionLabel.toLowerCase()} a record in {entry.tableLabel}
                    {entry.entityId ? ` (${entry.entityId.slice(0, 8)})` : ''}
                  </span>
                </div>
                {entry.changes.length > 0 ? (
                  <ul style={{ listStyle: 'none', padding: 0, margin: '0.35rem 0 0' }}>
                    {entry.changes.map((change) => (
                      <li
                        key={change.field}
                        className="text-secondary text-sm"
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        <code>{change.field}</code>
                        {change.before && change.after
                          ? `: ${change.before} to ${change.after}`
                          : `: ${change.after || change.before}`}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Surface>
  );
}
