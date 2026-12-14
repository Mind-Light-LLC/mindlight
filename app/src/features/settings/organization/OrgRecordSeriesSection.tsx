import { useState, type CSSProperties } from 'react';
import { SurfaceState } from '@components/ui/SurfaceState';
import {
  FISCAL_BASES,
  FISCAL_BASIS_LABELS,
  fiscalPeriodQualifier,
  type FiscalBasis,
} from '@lib/orgRecord/wikidataOrgModel';
import { SettingsField, SettingsGroup, SETTINGS_THEME as T, SETTINGS_TYPE as TY } from '../shell';
import { ORG_GRID, orgBtn, orgS, orgSel } from './orgRecordUiPrimitives';
import type { OrgRecordFactWrite, UseOrgRecordAssertionsResult } from './useOrgRecordAssertions';

const METRICS = [
  ['financials.total_revenue', 'totalRevenue', 'Total revenue (USD)', '450000'],
  ['financials.donations_received', 'donationsReceived', 'Donations received (USD)', '180000'],
  ['financials.total_assets', 'totalAssets', 'Total assets (USD)', '920000'],
  ['financials.endowment', 'endowment', 'Endowment (USD)', '250000'],
  ['governance.employees', 'employees', 'Employees', '12'],
  ['governance.members', 'members', 'Members', '350'],
  ['governance.volunteers', 'volunteers', 'Volunteers', '45'],
] as const;
const BASIS_O = FISCAL_BASES.map((b) => ({ value: b, label: FISCAL_BASIS_LABELS[b] }));
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const fmt = (v: number | undefined, m: boolean) =>
  typeof v === 'number' ? (m ? usd.format(v) : v.toLocaleString('en-US')) : '-';
const cSt = (m?: boolean): CSSProperties => ({
  ...TY.caption,
  color: m ? T.muted : T.ink,
  fontWeight: m ? 600 : 400,
  borderBottom: `1px solid ${T.divider}`,
});
const COLS = ['Fiscal year', 'Basis', ...METRICS.map((m) => m[2].replace(' (USD)', '')), 'Source'];

function buildSeriesWrites(fy: string, basis: FiscalBasis, vals: Record<string, string>) {
  const yr = fy.trim();
  if (!/^\d{4}$/.test(yr))
    return {
      writes: [] as OrgRecordFactWrite[],
      error: 'Enter a 4-digit fiscal year (for example, 2024).',
    };
  const qual = fiscalPeriodQualifier(Number(yr), basis);
  const writes: OrgRecordFactWrite[] = [];
  for (const [prefix, , label] of METRICS) {
    const raw = (vals[prefix] ?? '').trim().replace(/[$,\s]/g, '');
    if (!raw) continue;
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0)
      return { writes: [], error: `${label} must be a non-negative number.` };
    const gov = prefix.startsWith('governance.');
    const vs = gov
      ? { fiscalYear: Number(yr), basis, count: num }
      : { fiscalYear: Number(yr), basis, amount: num, currency: 'USD' };
    writes.push({
      entityDomain: gov ? 'governance' : 'financials',
      fieldKey: `${prefix}@${qual}`,
      valueScalar: String(num),
      valueStructured: vs,
    });
  }
  return writes.length
    ? { writes, error: null }
    : { writes, error: 'Enter at least one financial or operating scale metric.' };
}

type SeriesAssertions = Pick<
  UseOrgRecordAssertionsResult,
  'seriesEntries' | 'savingKey' | 'saveFactsBatch'
>;

export function OrgRecordSeriesSection({
  editable,
  assertions,
}: {
  editable: boolean;
  assertions: SeriesAssertions;
}) {
  const { seriesEntries, savingKey, saveFactsBatch } = assertions;
  const busy = savingKey !== null;
  const [fy, setFy] = useState(String(new Date().getFullYear() - 1));
  const [basis, setBasis] = useState<FiscalBasis>('audited');
  const [vals, setVals] = useState<Record<string, string>>({});
  const [seriesErr, setSeriesErr] = useState<string | null>(null);
  const addSnapshot = async () => {
    const { writes, error } = buildSeriesWrites(fy, basis, vals);
    setSeriesErr(error);
    if (
      !error &&
      (await saveFactsBatch(
        writes,
        `FY${fy.trim()} (${FISCAL_BASIS_LABELS[basis]}) snapshot saved`,
      ))
    )
      setVals({});
  };
  const cell = (m?: boolean, extra = '') => ({ style: cSt(m), className: `py-2 pr-3 ${extra}` });

  return (
    <SettingsGroup
      title="Annual financials & operating scale"
      description="Multi-year statements (P585) by fiscal year and basis."
    >
      <div className="py-2">
        {!seriesEntries.length ? (
          <SurfaceState
            state="empty"
            title="No annual snapshots recorded yet"
            description="Add a fiscal year snapshot below to record audited, Form 990, internal books, budget, or Wikidata figures."
          />
        ) : (
          <div className="overflow-x-auto mb-3">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr>
                  {COLS.map((c) => (
                    <th key={c} style={{ ...cSt(true), padding: '0.4rem 0.75rem 0.4rem 0' }}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {seriesEntries.map((e) => {
                  const isP = e.provenanceSources[0]?.providedOrInferred === 'provided';
                  return (
                    <tr key={e.key}>
                      <td {...cell(false, 'font-medium')}>FY{e.fiscalYear}</td>
                      <td {...cell()}>
                        <span style={orgS.chip()}>{FISCAL_BASIS_LABELS[e.basis]}</span>
                      </td>
                      {METRICS.map(([px, k]) => (
                        <td key={px} {...cell()}>
                          {fmt(e[k]?.value, !px.startsWith('governance.'))}
                        </td>
                      ))}
                      <td {...cell()}>
                        <span style={orgS.chip(isP)}>
                          {isP
                            ? 'Provided'
                            : `Inferred · ${e.provenanceSources[0]?.sourceSystem ?? 'wikidata'}`}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {editable && (
          <div style={orgS.div} className="pt-3">
            <div style={TY.label} className="mb-1">
              Add fiscal year snapshot
            </div>
            {seriesErr && (
              <div role="alert" style={orgS.ban} className="p-2 mb-2">
                {seriesErr}
              </div>
            )}
            <div className={ORG_GRID}>
              <SettingsField
                id="org-series-fy"
                label="Fiscal year (P585)"
                value={fy}
                onChange={setFy}
                placeholder="2024"
                disabled={busy}
              />
              {orgSel(
                'org-series-basis',
                'Reporting basis',
                BASIS_O,
                (v) => setBasis(v as FiscalBasis),
                basis,
                busy,
              )}
              {METRICS.map(([px, , lbl, ph]) => (
                <SettingsField
                  key={px}
                  id={`org-series-${px}`}
                  label={lbl}
                  value={vals[px] ?? ''}
                  onChange={(v) => setVals((p) => ({ ...p, [px]: v }))}
                  placeholder={ph}
                  disabled={busy}
                />
              ))}
            </div>
            {orgBtn('Add fiscal year snapshot', () => void addSnapshot(), false, busy)}
          </div>
        )}
      </div>
    </SettingsGroup>
  );
}
