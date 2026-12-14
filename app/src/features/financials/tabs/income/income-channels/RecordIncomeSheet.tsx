import React from 'react';
import { GlassSheet } from '@components/ui/glass';
import { financialsApi } from '@api';
import { orgLocalDate } from '@lib/orgLocalDate';

import { FINANCIAL_TAB_ACCENT } from '../../../theme/financialGlassTheme';
import RecordIncomeFieldset, { type RecordIncomeDraft } from './RecordIncomeFieldset';
import {
  isRecordIncomeRejected,
  validateRecordIncome,
  type RecordIncomeKind,
} from './recordIncomePayload';

/**
 * Record one gift that did not arrive through a rail.
 *
 * This exists because the browser cannot write a gift. Introspected live
 * 2026-08-25: `public.donations` grants no INSERT to `authenticated` and
 * carries no INSERT policy, so every path in this file goes through
 * `financialsApi.recordIncome` -> `finance-orchestrator`, which holds the
 * service role behind a membership check. Nothing here writes a table.
 *
 * The non-cash half is not optional decoration. The live database enforces
 * `donations_noncash_requires_disclosure`, so a stock or in-kind gift without
 * a category and a valuation technique is rejected by Postgres with a
 * constraint name. `validateRecordIncome` refuses it first, in a sentence.
 */

export interface RecordIncomeSheetProps {
  open: boolean;
  kind: RecordIncomeKind;
  nonprofitId?: string | null;
  onClose: () => void;
  /** Fired after a gift lands, so the tab refetches instead of guessing. */
  onRecorded: () => void;
}

const KIND_COPY: Record<RecordIncomeKind, { title: string; lead: string; amountLabel: string }> = {
  mail: {
    title: 'Record a check or cash gift',
    lead: 'A gift that arrived in the mail or by hand.',
    amountLabel: 'Amount',
  },
  daf: {
    title: 'Record a DAF grant',
    lead: 'A grant recommended to you from a donor-advised fund sponsor.',
    amountLabel: 'Amount',
  },
  securities: {
    title: 'Record a stock gift',
    lead: 'Shares transferred to you, valued on the date you received them.',
    amountLabel: 'Value on the date received',
  },
  in_kind: {
    title: 'Record an in-kind gift',
    lead: 'Donated goods, services or use of space.',
    amountLabel: 'Fair value',
  },
};

const KIND_OPTIONS: ReadonlyArray<{ value: RecordIncomeKind; label: string }> = [
  { value: 'mail', label: 'Check or cash' },
  { value: 'daf', label: 'DAF grant' },
  { value: 'securities', label: 'Stock' },
  { value: 'in_kind', label: 'In-kind' },
];

type Draft = RecordIncomeDraft;

const emptyDraft = (today: string): Draft => ({
  amount: '',
  receivedDate: today,
  donorName: '',
  donorEmail: '',
  isOrganization: false,
  noncashCategory: '',
  valuationTechnique: '',
  quantity: '',
  unitOfMeasure: '',
  monetizationPolicy: '',
  checkNumber: '',
  fund: '',
  note: '',
});

const todayIso = (): string => orgLocalDate();

const RecordIncomeSheet = ({
  open,
  kind: initialKind,
  nonprofitId,
  onClose,
  onRecorded,
}: RecordIncomeSheetProps) => {
  const [kind, setKind] = React.useState<RecordIncomeKind>(initialKind);
  const [draft, setDraft] = React.useState<Draft>(() => emptyDraft(todayIso()));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);

  // One key per opening of the sheet. It is the upsert conflict target, so a
  // double submit updates the row it already wrote instead of writing a second.
  const entryKey = React.useRef<string>('');
  React.useEffect(() => {
    if (!open) return;
    setKind(initialKind);
    setDraft(emptyDraft(todayIso()));
    setErrors({});
    setFailure(null);
    entryKey.current = `manual:${
      globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${performance.now()}`
    }`;
  }, [open, initialKind]);

  const set = <K extends keyof Draft>(field: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [field]: value }));

  const copy = KIND_COPY[kind];

  const submit = async () => {
    setFailure(null);
    if (!nonprofitId) {
      setFailure('This workspace is still loading. Try again in a moment.');
      return;
    }
    const result = validateRecordIncome({ ...draft, kind, externalId: entryKey.current });
    if (isRecordIncomeRejected(result)) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const { data, error } = await financialsApi.recordIncome(nonprofitId, result.payload);
      // The pipeline answers 200 with a per-item verdict, so a green HTTP call
      // is not proof the gift landed. Read the verdict, not the status.
      const row = (data as { results?: Array<{ success?: boolean; error?: string }> })
        ?.results?.[0];
      if (error || row?.success === false) {
        setFailure(
          row?.error || (error as Error | null)?.message || 'The gift could not be recorded.',
        );
        return;
      }
      onRecorded();
      onClose();
    } catch (caught) {
      setFailure((caught as Error)?.message || 'The gift could not be recorded.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <GlassSheet open={open} onClose={onClose} aria-label={copy.title} side="right">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1.4rem' }}>
        <div>
          <h3 className="text-primary m-0" style={{ fontSize: '1.1rem', fontWeight: 800 }}>
            {copy.title}
          </h3>
          <p className="text-sm text-secondary m-0 mt-1">{copy.lead}</p>
        </div>

        <RecordIncomeFieldset
          kind={kind}
          draft={draft}
          errors={errors}
          amountLabel={copy.amountLabel}
          kindOptions={KIND_OPTIONS}
          onKindChange={setKind}
          set={set}
        />

        {failure && (
          <p
            role="alert"
            className="text-sm m-0"
            style={{ color: 'var(--ml-color-danger, #b3261e)' }}
          >
            {failure}
          </p>
        )}

        {/* Sticky, because an in-kind gift needs nine fields to satisfy the
            disclosure constraint and the submit button otherwise sits below the
            fold on any laptop: the form would look like it had no way to
            finish. */}
        <div
          style={{
            position: 'sticky',
            bottom: 0,
            display: 'flex',
            gap: '0.6rem',
            marginTop: '0.2rem',
            paddingTop: '0.85rem',
            paddingBottom: '0.15rem',
            background:
              'linear-gradient(to top, var(--ml-glass-overlay-bg-solid, #ffffff) 62%, transparent)',
          }}
        >
          <button
            type="button"
            onClick={submit}
            disabled={submitting}
            style={{
              padding: '0.6rem 1.15rem',
              borderRadius: 999,
              border: `1px solid ${FINANCIAL_TAB_ACCENT}`,
              background: FINANCIAL_TAB_ACCENT,
              color: '#ffffff',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: submitting ? 'progress' : 'pointer',
              opacity: submitting ? 0.7 : 1,
            }}
          >
            {submitting ? 'Recording…' : 'Record it'}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="text-secondary"
            style={{
              padding: '0.6rem 1rem',
              borderRadius: 999,
              border: '1px solid var(--ml-color-border-subtle, rgba(26,26,23,0.16))',
              background: 'transparent',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    </GlassSheet>
  );
};

export default RecordIncomeSheet;
