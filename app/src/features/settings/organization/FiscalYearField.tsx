import { useMemo, useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { dashboardApi } from '@api';
import { useToast } from '@components/ui/Toast';
import CustomSelect from '@components/ui/CustomSelect';
import {
  fiscalYearEnd,
  fiscalYearOf,
  fiscalYearStart,
  formatFiscalYear,
  normalizeFiscalStartMonth,
} from '@lib/fiscalYear';
import { SettingsRow, SETTINGS_THEME as T } from '../shell';

/* ═══════════════════════════════════════════════════════════════════════════
   FISCAL YEAR START MONTH

   `nonprofits.fiscal_year_start_month` has existed for months, defaults to 1,
   and NOTHING in the product could write it. Measured against prod on
   2026-08-20: all 629 organizations sit on 1, and a grep for the column across
   `src` returns the generated types, one read hook, and nothing else.

   That is not a cosmetic gap. `src/lib/fiscalYear.ts` builds LYBUNT and SYBUNT
   on this field, and those are the two donor lists every development director
   asks for by name. On a July-June organization both were silently computed
   against the calendar year, which is the exact failure that file's header
   warns about. The arithmetic was correct the whole time; the input was
   unreachable.

   Self-saving on change rather than joining the panel's save bar. The bar is
   bound to `useOrganizationIdentityForm`, which is deliberately five string
   fields ("and no more"), and this is a numeric operating setting rather than
   part of the org's identity. One enum that commits on selection is also the
   right interaction for a control with twelve discrete values and no free
   text: there is nothing to proofread before saving.
   ═══════════════════════════════════════════════════════════════════════════ */

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** Value is the 1-based month the database stores. */
const MONTH_OPTIONS = MONTHS.map((label, index) => ({ label, value: index + 1 }));

export type FiscalYearFieldProps = {
  nonprofit?: Record<string, unknown> | null;
  /** False for members without org-manage rights: the control renders disabled. */
  canManage?: boolean;
  onRefresh?: (() => void) | null;
};

/**
 * Plain-language summary of the year the chosen month produces.
 *
 * Written out in full because "fiscal year start month: 7" tells an executive
 * director nothing, while "FY2026 runs July 2025 to June 2026" is checkable
 * against the document on their desk.
 */
export function describeFiscalYear(startMonth: number, now: Date): string {
  const month = normalizeFiscalStartMonth(startMonth);
  const label = fiscalYearOf(now, month);
  if (month === 1) {
    return `Your current fiscal year is ${label}, running January to December ${label}.`;
  }
  const start = fiscalYearStart(label, month);
  // fiscalYearEnd is the first instant of the NEXT year, so step back a day to
  // name the month the year actually ends in.
  const endExclusive = fiscalYearEnd(label, month);
  const end = new Date(endExclusive.getTime() - 86400000);
  const name = (d: Date) => `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return `Your current fiscal year is ${formatFiscalYear(label, month)}, running ${name(start)} to ${name(end)}.`;
}

export const FiscalYearField = ({
  nonprofit,
  canManage = true,
  onRefresh,
}: FiscalYearFieldProps) => {
  const toast = useToast();
  const stored = normalizeFiscalStartMonth(nonprofit?.fiscal_year_start_month);
  const [value, setValue] = useState(stored);
  const [seed, setSeed] = useState(stored);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Re-seed on a workspace switch by adjusting state during render, the same
  // pattern useOrganizationIdentityForm uses and for the same reason: an
  // effect here would commit the stale value for one paint.
  if (seed !== stored) {
    setSeed(stored);
    setValue(stored);
    setSaved(false);
  }

  const id = typeof nonprofit?.id === 'string' ? nonprofit.id : '';
  const editable = canManage && Boolean(id);

  const summary = useMemo(() => describeFiscalYear(value, new Date()), [value]);

  const commit = async (next: number) => {
    const previous = value;
    setValue(next);
    setSaved(false);
    if (!id) return;
    setSaving(true);
    try {
      const { error } = await dashboardApi.updateNonprofit(id, {
        fiscal_year_start_month: next,
      });
      if (error) throw error;
      setSaved(true);
      // Donor segments and every fiscal period read this off the org record,
      // so the parent refetch is what makes the change take effect elsewhere.
      onRefresh?.();
    } catch (err) {
      console.error('[FiscalYearField] Save error:', err);
      setValue(previous);
      toast.error('Could not save your fiscal year.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsRow
      first
      icon={<CalendarRange size={13} aria-hidden />}
      htmlFor="fiscal-year-start-month"
      label="Fiscal year starts in"
      description={
        <>
          {summary} This sets the periods used for donor lapse lists, financial statements, and
          filing deadlines.
          {saving && <span style={{ color: T.muted }}> Saving.</span>}
          {saved && !saving && <span style={{ color: T.success }}> Saved.</span>}
        </>
      }
      control={
        <CustomSelect
          id="fiscal-year-start-month"
          aria-label="Fiscal year starts in"
          value={value}
          options={MONTH_OPTIONS}
          disabled={!editable || saving}
          onChange={(ev) => void commit(Number(ev.target.value))}
          style={{ minWidth: 150 }}
        />
      }
    />
  );
};

export default FiscalYearField;
