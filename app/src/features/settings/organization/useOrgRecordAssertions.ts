import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  orgAssertionsApi,
  type CloseOrgRecordAssertionInput,
  type OrgAssertionRow,
  type OrgRecordAssertionInput,
} from '@api';
import { useToast } from '@components/ui/Toast';
import {
  groupAnnualSeries,
  groupGovernanceTenures,
  parseInceptionValue,
  resolveIcnpoFromNtee,
  type InceptionPrecision,
} from '@lib/orgRecord/wikidataOrgModel';

export type OrgRecordFactWrite = Omit<OrgRecordAssertionInput, 'nonprofitId'>;
export type IdentityDraft = {
  legalForm: string;
  fedTax: string;
  caTax: string;
  formationJur: string;
  incDate: string;
  incPrec: InceptionPrecision;
  icnpoCode: string;
};
type NpRow = Record<string, unknown> | null | undefined;
const str = (o: NpRow, k: string) => (typeof o?.[k] === 'string' ? (o[k] as string).trim() : '');
const idW = (k: string, v: string, vs: Record<string, unknown>): OrgRecordFactWrite => ({
  entityDomain: 'identity',
  fieldKey: k,
  valueScalar: v,
  valueStructured: vs,
});

export function extractIdentitySnapshot(np: NpRow, facts: ReadonlyMap<string, OrgAssertionRow>) {
  const g = (k: string) => facts.get(k)?.value_scalar ?? '';
  const hqRaw = str(np, 'state').toUpperCase();
  const hqCode = hqRaw ? (hqRaw.startsWith('US-') ? hqRaw : `US-${hqRaw}`) : '';
  const nteeCode = g('identity.ntee_code') || str(np, 'ntee_code');
  const inc = facts.get('identity.inception');
  const pInc = parseInceptionValue(
    inc?.value_scalar,
    inc?.value_structured?.precision as InceptionPrecision | undefined,
  );
  const wRow = facts.get('identity.field_of_work');
  const rawW = wRow?.value_structured?.items;
  const workItems = Array.isArray(rawW)
    ? rawW.filter((x): x is string => typeof x === 'string')
    : (wRow?.value_scalar ?? '')
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean);
  return {
    wikidataQid: g('identity.wikidata_qid') || str(np, 'wikidata_qid'),
    legacyLegal: str(np, 'legal_entity_type') || str(np, 'legal_form'),
    nteeCode,
    nteeSuggestion: resolveIcnpoFromNtee(nteeCode),
    hqCode,
    legalForm: g('identity.legal_form'),
    fedTax: g('identity.tax_status@US'),
    caTax: g('identity.tax_status@US-CA'),
    formationJur: g('identity.formation_jurisdiction') || hqCode,
    incDate: pInc?.date ?? inc?.value_scalar ?? '',
    incPrec: pInc?.precision ?? ('day' as InceptionPrecision),
    icnpoCode: g('identity.icnpo_sector'),
    workItems,
  };
}

export function buildIdentityFactWrites(
  d: IdentityDraft,
  snap: ReturnType<typeof extractIdentitySnapshot>,
  facts: ReadonlyMap<string, OrgAssertionRow>,
) {
  const writes: OrgRecordFactWrite[] = [];
  const jur = d.formationJur.trim().toUpperCase();
  const rows: Array<[string, string, string, Record<string, unknown>]> = [
    ['identity.legal_form', d.legalForm, snap.legalForm, { code: d.legalForm }],
    ['identity.tax_status@US', d.fedTax, snap.fedTax, { code: d.fedTax, jurisdiction: 'US' }],
    ['identity.tax_status@US-CA', d.caTax, snap.caTax, { code: d.caTax, jurisdiction: 'US-CA' }],
    [
      'identity.formation_jurisdiction',
      jur,
      facts.get('identity.formation_jurisdiction')?.value_scalar ?? '',
      { jurisdiction: jur },
    ],
  ];
  for (const [k, v, prev, vs] of rows) if (v && v !== prev) writes.push(idW(k, v, vs));
  if (d.incDate.trim()) {
    const p = parseInceptionValue(d.incDate, d.incPrec);
    if (!p)
      return {
        writes: [],
        incError: `Enter a valid ${d.incPrec === 'year' ? 'YYYY' : d.incPrec === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD'} date.`,
      };
    if (p.date !== snap.incDate || p.precision !== snap.incPrec)
      writes.push(idW('identity.inception', p.date, p));
  }
  return { writes, incError: null };
}

export function useOrgRecordAssertions(nonprofitId: string | null | undefined, enabled: boolean) {
  const toast = useToast();
  const [rows, setRows] = useState<OrgAssertionRow[]>([]);
  const [loading, setLoading] = useState(Boolean(enabled && nonprofitId));
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [ver, setVer] = useState(0);

  const loadFacts = useCallback(async (id: string, cancelled?: () => boolean) => {
    setError(null);
    const { data, error: err } = await orgAssertionsApi.listOrgRecordFacts(id);
    if (cancelled?.()) return;
    if (err) setError(err.message || 'Unable to load organizational record.');
    else setRows(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!enabled || !nonprofitId) {
      setRows([]);
      setLoading(false);
      setError(null);
      return undefined;
    }
    let live = true;
    setLoading(true);
    void loadFacts(nonprofitId, () => !live);
    return () => {
      live = false;
    };
  }, [enabled, nonprofitId, ver, loadFacts]);

  const reload = useCallback(() => {
    if (enabled && nonprofitId) setVer((v) => v + 1);
  }, [enabled, nonprofitId]);
  const factsByKey = useMemo(() => {
    const m = new Map<string, OrgAssertionRow>();
    for (const r of rows) if (r.valid_to === null && !m.has(r.field_key)) m.set(r.field_key, r);
    return m;
  }, [rows]);
  const seriesEntries = useMemo(() => groupAnnualSeries(rows), [rows]);
  const governance = useMemo(() => groupGovernanceTenures(rows), [rows]);

  const commit = useCallback(
    async (
      key: string,
      tasks: Array<(id: string) => Promise<{ error: Error | null }>>,
      okMsg: string,
    ) => {
      if (!nonprofitId) {
        toast.error('Select an organization first.');
        return false;
      }
      if (!tasks.length) return false;
      setSavingKey(key);
      let [ok, firstErr] = [0, ''];
      try {
        for (const fn of tasks) {
          const { error: err } = await fn(nonprofitId);
          if (err) firstErr ||= err.message;
          else ok += 1;
        }
        if (ok > 0) await loadFacts(nonprofitId);
        if (ok === tasks.length) {
          toast.success(okMsg);
          return true;
        }
        if (ok > 0) toast.partial(`Saved ${ok} of ${tasks.length} fields`, firstErr);
        else toast.error(firstErr || 'Could not update record assertion.');
        return false;
      } finally {
        setSavingKey(null);
      }
    },
    [loadFacts, nonprofitId, toast],
  );

  return {
    rows,
    factsByKey,
    seriesEntries,
    governance,
    loading,
    error,
    savingKey,
    reload,
    saveFact: useCallback(
      (i: OrgRecordFactWrite, m = 'Record updated') =>
        commit(i.fieldKey, [(id) => orgAssertionsApi.recordFact({ ...i, nonprofitId: id })], m),
      [commit],
    ),
    closeFact: useCallback(
      (i: Omit<CloseOrgRecordAssertionInput, 'nonprofitId'>, m = 'Record updated') =>
        commit(i.fieldKey, [(id) => orgAssertionsApi.closeFact({ ...i, nonprofitId: id })], m),
      [commit],
    ),
    saveFactsBatch: useCallback(
      (list: readonly OrgRecordFactWrite[], m: string) =>
        commit(
          list[0]?.fieldKey ?? 'batch',
          list.map((x) => (id: string) => orgAssertionsApi.recordFact({ ...x, nonprofitId: id })),
          m,
        ),
      [commit],
    ),
  };
}
export type UseOrgRecordAssertionsResult = ReturnType<typeof useOrgRecordAssertions>;
