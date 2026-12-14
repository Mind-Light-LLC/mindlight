/**
 * Pure derivations and Side Portal draft launchers for the Programs funding
 * workbenches (`funding`, `portfolio`, `reports`).
 */
import { getCampaignLinkedProgramId } from '../../../utils/getCampaignLinkedProgramId';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import type { AllocationWindowProgram } from './allocationWindowsRead';
import { compactUsd } from './fundingFace';
import {
  PROGRAMS_TEAL_HEX,
  launchProgramsSidePortal,
  type PortfolioCsvRow,
} from './programsPortalDraft';
import type { AwardedGrant, OutcomeHighlightItem } from './reportsFace';

export interface LocalAllocationPatch {
  grantName: string;
  amount: number;
  endDate: string;
}

export interface PortfolioMatrixEntry extends PortfolioCsvRow {
  programId: string;
  isRiskOrWatch: boolean;
  hasUncoveredGap: boolean;
}

const HEALTH_LABELS: Record<string, string> = {
  risk: 'At risk',
  watch: 'Watch',
  good: 'On track',
  unknown: 'Needs budget',
};

export function computeUncoveredGap(
  budget: number | null | undefined,
  allocated: number,
  campaignIn: number | null | undefined,
): number | null {
  if (typeof budget !== 'number' || !Number.isFinite(budget) || budget <= 0) return null;
  return Math.max(0, budget - Math.max(0, allocated) - Math.max(0, campaignIn ?? 0));
}

export function buildPortfolioMatrixEntries(data: ProgramsPageData): PortfolioMatrixEntry[] {
  const campaignCounts = new Map<string, number>();
  for (const c of data.campaigns) {
    const pid = getCampaignLinkedProgramId(c as unknown as Record<string, unknown>);
    if (pid) campaignCounts.set(pid, (campaignCounts.get(pid) ?? 0) + 1);
  }
  const proposalCounts = new Map<string, number>();
  for (const prop of data.fieldReports.proposals) {
    if (prop.program_id) {
      proposalCounts.set(prop.program_id, (proposalCounts.get(prop.program_id) ?? 0) + 1);
    }
  }
  return data.programs.map((program) => {
    const fin = data.financials[program.id];
    const health = fin?.health ?? 'unknown';
    const budgetUsd = typeof fin?.budget === 'number' ? fin.budget : null;
    const spend90dUsd = typeof fin?.spend === 'number' ? fin.spend : null;
    const active = data.activeEnrollment?.byProgram[program.id];
    const participants =
      typeof active === 'number' && active > 0
        ? active
        : typeof program.beneficiaries_served === 'number' && program.beneficiaries_served > 0
          ? program.beneficiaries_served
          : null;
    const baseCost = budgetUsd ?? spend90dUsd;
    const costPerParticipantUsd =
      baseCost !== null && participants !== null && participants > 0
        ? Math.round(baseCost / participants)
        : null;
    const grantCoveragePct = typeof fin?.coverage === 'number' ? fin.coverage : null;
    const campaigns = campaignCounts.get(program.id) ?? 0;
    const reports = proposalCounts.get(program.id) ?? 0;
    const parts = [
      grantCoveragePct !== null ? `${grantCoveragePct}% grant covered` : 'No grant coverage',
      campaigns > 0 ? `${campaigns} campaign` : null,
      reports > 0 ? `${reports} field report` : null,
    ].filter((part): part is string => Boolean(part));

    return {
      programId: program.id,
      programName: program.name,
      status: program.status ?? 'active',
      healthLabel: HEALTH_LABELS[health] ?? 'Needs budget',
      budgetUsd,
      spend90dUsd,
      participants,
      costPerParticipantUsd,
      grantCoveragePct,
      outcomeSummary: parts.join(' · '),
      isRiskOrWatch: health === 'risk' || health === 'watch',
      hasUncoveredGap: (grantCoveragePct ?? 0) < 100,
    };
  });
}

export function streamFundingRenewalCase(
  program: ProgramsPageProgram,
  data: ProgramsPageData,
  win: AllocationWindowProgram | undefined,
  patch: LocalAllocationPatch | undefined,
  closePopup?: () => void,
): void {
  const fin = data.financials[program.id];
  const grantLabel = patch?.grantName ?? win?.grantName ?? 'Unallocated program funding';
  const cliffLabel = patch?.endDate ?? win?.latestEnd ?? 'No approved grant end date recorded';
  const approvedTotal = (win?.approvedAmount ?? 0) + (patch?.amount ?? 0);
  const gap = computeUncoveredGap(fin?.budget, approvedTotal, fin?.moneyIn);
  const budgetText = typeof fin?.budget === 'number' ? compactUsd(fin.budget) : 'Not set';
  const gapText = gap !== null ? compactUsd(gap) : 'Budget required to compute gap';

  launchProgramsSidePortal(
    {
      id: `program-funding-renewal-${program.id}`,
      kind: 'donor_brief',
      artifactKind: 'funder-report',
      domainLabel: 'Programs',
      accentHex: PROGRAMS_TEAL_HEX,
      eyebrowLabel: 'Grant Cliff & Renewal Case',
      bodyLabel: 'Renewal & Gap Brief',
      title: `Funding Renewal Case: ${program.name}`,
      audienceLabel: `Funders & Institutional Partners (${program.name})`,
      subject: `Funding Renewal & Gap Brief: ${program.name}`,
      fallbackBody: [
        `Funding Renewal & Gap Brief: ${program.name}`,
        `Current Grant Window: ${grantLabel} (${cliffLabel})`,
        `Program Budget: ${budgetText} | Allocated Support: ${compactUsd(approvedTotal)}`,
        `Uncovered Budget Gap: ${gapText}`,
        `Renewal Priority: Secure continuation support ahead of ${cliffLabel} for ${program.name}.`,
      ].join('\n'),
      prompt: `Draft a grounded Funding Renewal & Gap Brief for program "${program.name}". Cite its budget (${budgetText}), allocated grant funding (${compactUsd(approvedTotal)} via ${grantLabel}), funding cliff (${cliffLabel}), and uncovered budget gap (${gapText}).`,
      citations: [
        `Program record: ${program.name} (${program.status ?? 'active'})`,
        `Program budget: ${budgetText}; 90-day spend: ${typeof fin?.spend === 'number' ? compactUsd(fin.spend) : 'Not recorded'}`,
        `Active grant coverage: ${grantLabel} (${compactUsd(approvedTotal)} allocated, cliff: ${cliffLabel})`,
        `Uncovered budget gap: ${gapText}`,
      ],
      autoStream: true,
    },
    closePopup,
  );
}

export function streamPortfolioExecutiveReview(
  data: ProgramsPageData,
  entries: readonly PortfolioMatrixEntry[],
  closePopup?: () => void,
): void {
  const totalBudget = entries.reduce((sum, e) => sum + (e.budgetUsd ?? 0), 0);
  const totalSpend = entries.reduce((sum, e) => sum + (e.spend90dUsd ?? 0), 0);
  const riskRows = entries.filter((e) => e.isRiskOrWatch);
  const costedRows = entries.filter((e) => e.costPerParticipantUsd !== null);
  const served30d = data.peopleServed?.active_people ?? null;

  launchProgramsSidePortal(
    {
      id: `programs-executive-portfolio-${data.nonprofitId || 'org'}`,
      kind: 'donor_brief',
      artifactKind: 'program-story',
      domainLabel: 'Programs',
      accentHex: PROGRAMS_TEAL_HEX,
      eyebrowLabel: 'Executive Portfolio Review',
      bodyLabel: 'Portfolio Coverage & Cost Brief',
      title: 'Executive Program Portfolio Review',
      audienceLabel: 'Executive Leadership & Board',
      subject: 'Executive Program Portfolio & Cost-Per-Participant Review',
      fallbackBody: [
        'Executive Program Portfolio Review',
        `Programs Evaluated: ${entries.length} | Combined Budget: ${compactUsd(totalBudget)} | 90-Day Spend: ${compactUsd(totalSpend)}`,
        `Programs Flagged (Risk / Watch): ${riskRows.length} | Verified Cost/Person: ${costedRows.length}`,
        ...entries.map(
          (e) =>
            `- ${e.programName} (${e.healthLabel}): Budget ${e.budgetUsd !== null ? compactUsd(e.budgetUsd) : 'Unset'}, Cost/Person ${e.costPerParticipantUsd !== null ? compactUsd(e.costPerParticipantUsd) : 'Needs enrollment'}, ${e.outcomeSummary}`,
        ),
      ].join('\n'),
      prompt: `Write an Executive Portfolio Review comparing our ${entries.length} programs across budget (${compactUsd(totalBudget)} total), 90-day spend (${compactUsd(totalSpend)}), cost per participant, and outcome/grant coverage. Highlight ${riskRows.length} risk/watch programs.`,
      citations: [
        `Portfolio totals: ${entries.length} programs, ${compactUsd(totalBudget)} combined budget, ${compactUsd(totalSpend)} 90-day spend`,
        served30d !== null
          ? `Trailing 30-day delivery: ${served30d.toLocaleString('en-US')} people served`
          : 'Participant counts read per program record',
        ...entries
          .slice(0, 4)
          .map(
            (e) =>
              `${e.programName}: ${e.healthLabel}, budget ${e.budgetUsd !== null ? compactUsd(e.budgetUsd) : 'unset'}, cost/person ${e.costPerParticipantUsd !== null ? compactUsd(e.costPerParticipantUsd) : 'pending enrollment'}`,
          ),
      ],
      autoStream: true,
    },
    closePopup,
  );
}

export function launchFunderProgressDraft(
  data: ProgramsPageData,
  selectedAward: AwardedGrant | null,
  selectedProgram: ProgramsPageProgram | null,
  checkedHighlights: readonly OutcomeHighlightItem[],
  closePopup?: () => void,
): void {
  const awardTitle = selectedAward?.title ?? 'Institutional Grant Award';
  const funderName = selectedAward?.funder ?? 'Grant Program Officer';
  const awardAmt =
    selectedAward?.awardedAmount !== null && selectedAward?.awardedAmount !== undefined
      ? compactUsd(selectedAward.awardedAmount)
      : 'Award on record';
  const progName = selectedProgram?.name ?? 'Organization Programs';
  const fin = selectedProgram ? data.financials[selectedProgram.id] : undefined;
  const spendLine =
    typeof fin?.spend === 'number' && typeof fin?.budget === 'number'
      ? `${compactUsd(fin.spend)} 90-day spend against ${compactUsd(fin.budget)} budget`
      : 'Program budget tracked in workspace';

  launchProgramsSidePortal(
    {
      id: `funder-progress-report-${selectedAward?.id ?? 'general'}-${selectedProgram?.id ?? 'org'}`,
      kind: 'stewardship_note',
      artifactKind: 'funder-report',
      domainLabel: 'Programs',
      accentHex: PROGRAMS_TEAL_HEX,
      eyebrowLabel: 'Funder Progress Report',
      bodyLabel: 'Progress Report & Cover Note',
      title: `Funder Progress Report: ${awardTitle}`,
      donorName: funderName,
      audienceLabel: `${funderName} (${awardTitle})`,
      subject: `Progress Report: ${progName} (${awardTitle})`,
      fallbackBody: [
        `Dear ${funderName},`,
        '',
        `Thank you for your partnership through ${awardTitle} (${awardAmt}). Below is our grounded progress update for ${progName}:`,
        ...(checkedHighlights.length > 0
          ? checkedHighlights.map((h) => `- ${h.label} [${h.source}]`)
          : ['- Delivery and enrollment tracking active on record.']),
        `Financial Stewardship: ${spendLine}.`,
      ].join('\n'),
      prompt: `Draft a funder progress report and cover email to ${funderName} for "${awardTitle}" (${awardAmt}) covering program "${progName}". Include verified highlights: ${checkedHighlights.map((h) => h.label).join('; ') || 'active service delivery'}. Financial context: ${spendLine}.`,
      citations: [
        `Award record: ${awardTitle} (${funderName}, ${awardAmt})`,
        `Program record: ${progName} (${spendLine})`,
        ...checkedHighlights.map((h) => `${h.source}: ${h.label}`),
      ],
      autoStream: true,
    },
    closePopup,
  );
}
