/**
 * Posture and jurisdiction card modules (`obligations`, `where-you-operate`) plus the
 * shared card builder and deep-link door context for the Compliance V8 card page.
 */
import React, { type ReactNode } from 'react';
import { MapPin, Scale } from 'lucide-react';
import * as W from '@features/widgets';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { useCompliancePageData } from '../data/CompliancePageDataProvider';
import { faceToCardState } from './verificationEmpty';
import {
  formatJurisdictionSummary,
  whereYouOperateFigureModel,
  type JurisdictionSummary,
} from './jurisdictionFormat';
import { obligationsChecklistModel, obligationsFace } from './obligationsFace';
import { useObligationsExpandedModel } from './obligationsExpandedModel';
import { useWhereYouOperateExpandedModel } from './whereYouOperateExpandedModel';

export { faceToCardState };

export const OBLIGATIONS_SUBTABS = ['filing', 'restricted-funds', 'governance', 'reports'] as const;
export type ObligationsSubTab = (typeof OBLIGATIONS_SUBTABS)[number];

export function isObligationsSubTab(tab: string | null | undefined): tab is ObligationsSubTab {
  return typeof tab === 'string' && (OBLIGATIONS_SUBTABS as readonly string[]).includes(tab);
}

export interface ComplianceCardDoors {
  initialObligationsTab: ObligationsSubTab;
  onOpenSurface: (target: string) => void;
}

const ComplianceCardDoorsContext = React.createContext<ComplianceCardDoors | null>(null);

export function ComplianceCardDoorsProvider(p: {
  value: ComplianceCardDoors;
  children: ReactNode;
}) {
  return (
    <ComplianceCardDoorsContext.Provider value={p.value}>
      {p.children}
    </ComplianceCardDoorsContext.Provider>
  );
}

export function useComplianceCardDoors(): ComplianceCardDoors {
  return (
    React.useContext(ComplianceCardDoorsContext) ?? {
      initialObligationsTab: 'filing',
      onOpenSurface: (target: string) =>
        dispatchDashboardTabNavigation(target, 'Open compliance surface'),
    }
  );
}

export const S1 = W.cardSize(1, 1);
export const S2X1 = W.cardSize(2, 1);
export const S2X2 = W.cardSize(2, 2);
export const S4X2 = W.cardSize(4, 2);

export function complianceCard(
  key: string,
  title: string,
  presets: readonly W.CardSize[],
  defaultSize: W.CardSize,
) {
  return W.defineCard({
    key,
    title,
    page: 'verification',
    group: 'programs',
    hasSummaryFace: true,
    size: { min: S1, max: S4X2, presets, defaultSize },
  });
}

export const OBLIGATIONS_CARD: W.CardModule = {
  card: complianceCard('obligations', 'Obligations', [S1, S2X1, S2X2, S4X2], S4X2),
  icon: Scale,
  popup: {
    size: 'full',
    sentence:
      'Every filing, restricted-fund, governance, and reporting obligation evaluated against your records.',
    source: 'From IRS filings, restricted funds, policy attestations, and annual reports.',
  },
  useCardState: () => {
    const d = useCompliancePageData();
    return faceToCardState(obligationsFace(d), d.retry);
  },
  stencil: {
    kind: 'checklist',
    useModel: (view: W.StencilView) => obligationsChecklistModel(useCompliancePageData(), view),
  },
  expanded: {
    kind: 'graph-explorer',
    shape: 'wide',
    useModel: useObligationsExpandedModel,
  },
};

export type { JurisdictionSummary };

export function jurisdictionSummary(
  nonprofit: Record<string, unknown> | null,
): JurisdictionSummary {
  return formatJurisdictionSummary(nonprofit);
}

export const WHERE_YOU_OPERATE_CARD: W.CardModule = {
  card: complianceCard('where-you-operate', 'Where you operate', [S1, S2X1, S2X2], S1),
  icon: MapPin,
  popup: {
    size: 'wide',
    sentence: 'The federal and state rule packs that bind Phil for your organization.',
    source: 'From your organization profile and recorded jurisdiction assertions.',
  },
  useCardState: () =>
    useCompliancePageData().nonprofit
      ? { status: 'ready' }
      : W.emptyCardState({
          title: 'No organization open',
          message: 'Jurisdiction rules show up here once an organization is open.',
          action: W.settingsDoor('workspace', 'Choose an organization'),
        }),
  stencil: {
    kind: 'figure',
    useModel: (view: W.StencilView) =>
      whereYouOperateFigureModel(useCompliancePageData().nonprofit, view),
  },
  expanded: {
    kind: 'dossier-split',
    shape: 'wide',
    useModel: useWhereYouOperateExpandedModel,
  },
};
