/**
 * Expanded stencil model hooks for the Giving reports & statements gallery cards
 * (`reports`, `statements`). Preserves IRS Sec. 170 full-amount disclosure.
 */
import { useCallback, useMemo, useState } from 'react';
import { clampStencilText, compactSlotMoney } from '@features/widgets';
import type {
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedStencilContext,
  MediaGalleryModel,
} from '@features/widgets';
import {
  downloadCsv,
  exportFilename,
  lapsedCsv,
  statementsCsv,
  ytdGiftsCsv,
} from '../../../donor-reports/reportsExport';
import { buildStatements } from '../../../donor-reports/reportsSeries';
import {
  buildStatementCoverLiveDraft,
  openLiveDraftInSidePortal,
} from '../../../donor-reports/reportSidePortalBridge';
import { useDonorCardData } from '../../data/DonorCardData';
import { plural } from './faces';
import { buildYtdGiftLedger } from './givingLedgerModel';

const MAX_STATEMENT_ITEMS = 24;
const NO_DEDUCTIBLE_DISCLOSURE =
  'Full amount given; no deductible amount is recorded. Confirm deductible treatment with tax counsel.';

export function useReportsExpanded(ctx: ExpandedStencilContext): MediaGalleryModel {
  const { giving, asOf } = useDonorCardData();
  const statements = useMemo(
    () => buildStatements(giving.set.donors, giving.year),
    [giving.set.donors, giving.year],
  );
  const ledger = useMemo(() => buildYtdGiftLedger(giving), [giving]);
  const latestRetention = giving.retention.years.find(
    (y) => y.retentionRate !== null && !y.partialYear,
  );

  const onAction = useCallback(
    (ev: ExpandedActionEvent) => {
      if (ev.actionId === 'open-retention') ctx.open('retention');
      else if (ev.actionId === 'open-lapsed') ctx.open('lapsed');
      else if (ev.actionId === 'open-statements') ctx.open('statements');
      else if (ev.actionId === 'export-lapsed' && ctx.visibility === 'full') {
        downloadCsv(exportFilename('lapsed-lybunt', giving.year, asOf), lapsedCsv(giving.lybunt));
      } else if (ev.actionId === 'export-ytd' && ctx.visibility === 'full') {
        const csv = ytdGiftsCsv(
          ledger.map((r) => ({
            date: r.date,
            donorName: r.donorName,
            donorEmail: r.donorEmail,
            amount: r.amount,
            designation: r.designation,
            donorYtdTotal: r.donorYtdTotal,
          })),
        );
        downloadCsv(exportFilename('ytd-giving', giving.year, asOf), csv);
      }
    },
    [asOf, ctx, giving.lybunt, giving.year, ledger],
  );

  const items: MediaGalleryModel['items'] = [
    {
      id: 'retention-report',
      eyebrow: 'Retention',
      title: 'Year-over-year donor retention',
      meta: latestRetention
        ? `${latestRetention.retained} of ${latestRetention.priorYearDonors} donors retained in ${latestRetention.year}`
        : 'Needs two calendar years of completed gifts',
      metric: latestRetention
        ? `${Math.round((latestRetention.retentionRate ?? 0) * 100)}%`
        : 'N/A',
      action: { id: 'open-retention', label: 'Open retention', tone: 'primary' },
    },
    {
      id: 'lapsed-report',
      eyebrow: 'LYBUNT & SYBUNT',
      title: 'Donors not back this year',
      meta: `${giving.lybunt.length} donors gave in ${giving.year - 1} and not yet in ${giving.year}`,
      metric: `${giving.lybunt.length} donors`,
      action: { id: 'open-lapsed', label: 'Open lapsed', tone: 'outline' },
    },
    {
      id: 'statements-report',
      eyebrow: 'IRS Sec. 170 summary',
      title: `${giving.year} year-end giving statements`,
      meta: NO_DEDUCTIBLE_DISCLOSURE,
      metric: `${statements.length} ready`,
      action: { id: 'open-statements', label: 'Open statements', tone: 'outline' },
    },
  ];

  return {
    headline: `${giving.set.countedGifts.toLocaleString('en-US')} gifts`,
    statusPill: `${giving.set.donors.length} donors`,
    headerActions:
      ctx.visibility === 'full' && ledger.length > 0
        ? [{ id: 'export-ytd', label: 'Export YTD CSV', tone: 'outline' }]
        : [],
    handlers: { onAction },
    items: giving.set.countedGifts > 0 ? items : [],
    zeroLine: 'Import giving history to generate donor reports and statements.',
  };
}

export function useStatementsExpanded(ctx: ExpandedStencilContext): MediaGalleryModel {
  const { giving, orgName, asOf } = useDonorCardData();
  const years = useMemo(() => giving.retention.years.map((y) => y.year), [giving.retention.years]);
  const [selectedYear, setSelectedYear] = useState<number>(giving.year);
  const activeYear = years.includes(selectedYear) ? selectedYear : (years[0] ?? giving.year);

  const statements = useMemo(
    () => buildStatements(giving.set.donors, activeYear),
    [activeYear, giving.set.donors],
  );

  const onSelectChip = useCallback((ev: ExpandedChipEvent) => {
    if (ev.groupId !== 'lens') return;
    const yr = Number(ev.chipId);
    if (Number.isFinite(yr)) setSelectedYear(yr);
  }, []);

  const onAction = useCallback(
    (ev: ExpandedActionEvent) => {
      if (
        ev.actionId === 'export-statements' &&
        ctx.visibility === 'full' &&
        statements.length > 0
      ) {
        downloadCsv(exportFilename('statements', activeYear, asOf), statementsCsv(statements));
        return;
      }
      if (ev.actionId === 'draft-cover' && ev.itemId && ctx.visibility === 'full') {
        const stmt = statements.find((s) => s.key === ev.itemId);
        if (!stmt) return;
        const draft = buildStatementCoverLiveDraft({
          donorKey: stmt.key,
          donorName: stmt.name,
          donorEmail: stmt.email,
          year: activeYear,
          giftCount: stmt.giftCount,
          total: stmt.total,
          orgName: orgName ?? undefined,
        });
        openLiveDraftInSidePortal(draft, ctx.collapse);
      }
    },
    [activeYear, asOf, ctx, orgName, statements],
  );

  const items: MediaGalleryModel['items'] =
    ctx.visibility === 'summary'
      ? []
      : statements.slice(0, MAX_STATEMENT_ITEMS).map((stmt) => ({
          id: stmt.key,
          eyebrow: `${activeYear} full amount`,
          title: clampStencilText(stmt.name, 'rowTitle'),
          meta: clampStencilText(
            `${stmt.giftCount} ${plural(stmt.giftCount, 'gift')}. ${NO_DEDUCTIBLE_DISCLOSURE}`,
            'calloutNote',
          ),
          metric: compactSlotMoney(stmt.total, 'pill'),
          action: { id: 'draft-cover', label: 'Draft cover email', tone: 'outline' },
        }));

  return {
    headline: `${statements.length.toLocaleString('en-US')} ${plural(statements.length, 'statement')}`,
    statusPill: `${activeYear} full amount`,
    lens:
      years.length > 0
        ? {
            activeId: String(activeYear),
            chips: years.slice(0, 4).map((y) => ({ id: String(y), label: String(y) })),
          }
        : undefined,
    headerActions:
      ctx.visibility === 'full' && statements.length > 0
        ? [{ id: 'export-statements', label: 'Export CSV', tone: 'primary' }]
        : [],
    handlers: { onSelectChip, onAction },
    items,
    zeroLine:
      ctx.visibility === 'summary'
        ? `${statements.length} year-end statements ready for ${activeYear}. Donor names are hidden in summary view.`
        : `No completed gifts in ${activeYear} to generate statements.`,
  };
}
