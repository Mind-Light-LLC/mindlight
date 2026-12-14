/**
 * Expanded stencil model hooks for the 3 Universal CRM cards:
 * - `institutional-accounts` -> `dossier-split`
 * - `pledge-schedules` -> `graph-explorer` (gantt)
 * - `duplicate-queue` -> `action-queue`
 * All three wire directly to `@api` CRM reads and governed writes (`confirm` required).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  listCrmAffiliations,
  listCrmOrganizations,
  listCrmPledgesWithInstallments,
  recordCrmInstallmentPayment,
  type CrmAffiliationRow,
  type CrmOrganizationRow,
  type CrmPledgeWithInstallments,
} from '@api';
import { clampStencilText, compactSlotMoney, v8Usd } from '@features/widgets';
import type {
  DossierSplitModel,
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedStencilContext,
  GanttLaneDatum,
  GraphExplorerModel,
} from '@features/widgets';
import { formatDay } from '../../donor-pledges/pledgeModel';
import { useDonorCardData } from '../data/DonorCardData';

const MAX_ORG_ITEMS = 40;
const MAX_PLEDGE_LANES = 10;

export function useInstitutionalAccountsExpanded(ctx: ExpandedStencilContext): DossierSplitModel {
  const { nonprofitId } = useDonorCardData();
  const [orgs, setOrgs] = useState<CrmOrganizationRow[]>([]);
  const [affiliations, setAffiliations] = useState<CrmAffiliationRow[]>([]);
  const [loading, setLoading] = useState(Boolean(nonprofitId));
  const [error, setError] = useState<string | null>(null);
  const [lens, setLens] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!nonprofitId) {
      setOrgs([]);
      setAffiliations([]);
      setLoading(false);
      return undefined;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    void Promise.all([listCrmOrganizations(nonprofitId), listCrmAffiliations(nonprofitId)])
      .then(([orgRes, affRes]) => {
        if (!alive) return;
        if (orgRes.error) {
          setError(orgRes.error.message || 'Could not load institutional accounts.');
          setOrgs([]);
          setAffiliations([]);
        } else {
          setOrgs(orgRes.data);
          setAffiliations(affRes.error ? [] : affRes.data);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Could not load institutional accounts.');
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [nonprofitId]);

  const filtered = useMemo(() => {
    if (lens === 'all') return orgs;
    return orgs.filter((o) => (o.organization_kind ?? '').toLowerCase().includes(lens));
  }, [lens, orgs]);

  const active = useMemo(
    () => filtered.find((o) => o.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );

  const onSelectChip = useCallback((ev: ExpandedChipEvent) => {
    if (ev.groupId !== 'lens') return;
    setLens(ev.chipId);
    setSelectedId(null);
  }, []);

  const isSummary = ctx.visibility === 'summary';
  const items = isSummary
    ? []
    : filtered.slice(0, MAX_ORG_ITEMS).map((o) => ({
        id: o.id,
        title: clampStencilText(o.name, 'rowTitle'),
        sub: clampStencilText(o.organization_kind || 'Institutional account', 'rowTitle'),
        badge: clampStencilText(o.ein || 'Account', 'chip'),
      }));

  const activeAffs = active ? affiliations.filter((a) => a.crm_organization_id === active.id) : [];

  return {
    headline: `${orgs.length.toLocaleString('en-US')} accounts`,
    statusPill: `${affiliations.length} affiliations`,
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: `All (${orgs.length})` },
        { id: 'foundation', label: 'Foundations' },
        { id: 'corporation', label: 'Corporations' },
        { id: 'daf', label: 'DAF sponsors' },
      ],
    },
    handlers: { onSelectChip, onSelectItem: setSelectedId },
    loading,
    error: error ?? undefined,
    listTitle: 'Institutional accounts',
    items,
    selectedId: active?.id ?? null,
    detail:
      isSummary || !active
        ? null
        : {
            eyebrow: active.organization_kind || 'Institutional donor',
            title: clampStencilText(active.name, 'rowTitle'),
            subtitle: clampStencilText(
              active.website || active.notes_summary || 'Institutional donor record',
              'calloutNote',
            ),
            pairs: [
              { label: 'EIN', value: active.ein || 'Not recorded' },
              { label: 'Type', value: active.organization_kind || 'Organization' },
              { label: 'Affiliations', value: String(activeAffs.length) },
              { label: 'Status', value: active.deleted_at ? 'Archived' : 'Active' },
            ],
            actions: [],
          },
    zeroLine: isSummary
      ? `${orgs.length} institutional accounts tracked. Account details are hidden in summary view.`
      : 'No foundations, corporations, or DAF sponsors recorded yet.',
  };
}

export function usePledgeSchedulesExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const { nonprofitId } = useDonorCardData();
  const [pledges, setPledges] = useState<CrmPledgeWithInstallments[]>([]);
  const [loading, setLoading] = useState(Boolean(nonprofitId));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!nonprofitId) {
      setPledges([]);
      setLoading(false);
      return undefined;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    void listCrmPledgesWithInstallments(nonprofitId)
      .then((res) => {
        if (!alive) return;
        if (res.error) {
          setError(res.error.message || 'Could not load pledge schedules.');
          setPledges([]);
        } else {
          setPledges(res.data);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Could not load pledge schedules.');
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [nonprofitId, attempt]);

  const nextUnpaid = useMemo(() => {
    for (const p of pledges) {
      const inst = p.installments.find(
        (i) => i.status !== 'paid' && i.status !== 'cancelled' && i.status !== 'written_off',
      );
      if (inst) return { pledge: p, installment: inst };
    }
    return null;
  }, [pledges]);

  const onAction = useCallback(
    async (ev: ExpandedActionEvent) => {
      if (ev.actionId !== 'record-next-payment' || !nextUnpaid || busy) return;
      setBusy(true);
      setError(null);
      const res = await recordCrmInstallmentPayment({
        pledgeId: nextUnpaid.pledge.id,
        installmentId: nextUnpaid.installment.id,
        paidAmount: nextUnpaid.installment.scheduled_amount,
        paidAt: new Date().toISOString(),
      });
      setBusy(false);
      if (res.error) {
        setError(res.error.message || 'Could not record installment payment.');
        return;
      }
      setAttempt((n) => n + 1);
      ctx.onDataMutated?.(['pledge-schedules', 'commitments']);
    },
    [busy, ctx, nextUnpaid],
  );

  const paidOf = (p: CrmPledgeWithInstallments): number =>
    p.installments.reduce((sum, inst) => sum + (Number(inst.paid_amount) || 0), 0);
  const totalCommitted = pledges.reduce((sum, p) => sum + (Number(p.total_amount) || 0), 0);
  const totalPaid = pledges.reduce((sum, p) => sum + paidOf(p), 0);

  const lanes: GanttLaneDatum[] = pledges.slice(0, MAX_PLEDGE_LANES).map((p, idx) => {
    const total = Math.max(1, Number(p.total_amount) || 0);
    const paid = Math.max(0, paidOf(p));
    const pct = Math.max(8, Math.min(100, Math.round((paid / total) * 100)));
    const label =
      ctx.visibility === 'summary'
        ? `Schedule #${idx + 1}`
        : clampStencilText(p.pledge_title || 'Pledge schedule', 'rowTitle');
    return {
      id: p.id,
      label,
      sublabel: `${p.installments.length} installments`,
      startPct: 0,
      widthPct: pct,
      tone: p.status === 'fulfilled' ? 's2' : 's1',
      amountLabel: compactSlotMoney(Number(p.total_amount) || 0, 'pill'),
    };
  });

  const headerActions: ExpandedAction[] = [];
  if (ctx.visibility === 'full' && nextUnpaid && !ctx.readOnlyActor) {
    headerActions.push({
      id: 'record-next-payment',
      label: busy ? 'Recording...' : 'Record next payment',
      tone: 'primary',
      disabled: busy,
      confirm: {
        prompt: `Record ${v8Usd(nextUnpaid.installment.scheduled_amount)} payment due ${formatDay(nextUnpaid.installment.due_date)} on "${nextUnpaid.pledge.pledge_title || 'pledge'}"?`,
        confirmLabel: 'Record payment',
      },
    });
  }

  return {
    headline: v8Usd(totalCommitted),
    statusPill: `${pledges.length} ${pledges.length === 1 ? 'schedule' : 'schedules'}`,
    headerActions,
    handlers: { onAction },
    loading,
    error: error ?? undefined,
    graph:
      lanes.length > 0
        ? { kind: 'gantt', lanes, axis: ['0% paid', '50%', '100% fulfilled'] }
        : null,
    callout: {
      eyebrow: 'Fulfillment progress',
      value: v8Usd(totalPaid),
      note: clampStencilText(
        nextUnpaid
          ? `Next scheduled payment: ${v8Usd(nextUnpaid.installment.scheduled_amount)} due ${formatDay(nextUnpaid.installment.due_date)}.`
          : 'All scheduled installments are paid.',
        'calloutNote',
      ),
    },
    metrics: [
      { label: 'Committed', value: compactSlotMoney(totalCommitted, 'pill') },
      { label: 'Paid', value: compactSlotMoney(totalPaid, 'pill') },
      {
        label: 'Remaining',
        value: compactSlotMoney(Math.max(0, totalCommitted - totalPaid), 'pill'),
      },
    ],
    zeroLine: 'No multi-installment pledge schedules recorded yet.',
  };
}

export { toDuplicateInputs, useDuplicateQueueExpanded } from './crmDuplicateExpanded';
