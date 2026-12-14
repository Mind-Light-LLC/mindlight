import type { ExpenseRequestRow } from '../../financeCardData';
import {
  FINANCE_GREEN_HEX,
  fmtDollars,
  fmtMinorCents,
  type SpendingLiveDraftPayload,
} from './spendingWorkbenchesModel';

export interface FunctionalSplit {
  programPct: number;
  adminPct: number;
  fundraisingPct: number;
}

export function functionalSplitTotal(split: FunctionalSplit): number {
  const raw =
    (Number(split.programPct) || 0) +
    (Number(split.adminPct) || 0) +
    (Number(split.fundraisingPct) || 0);
  return Math.round(raw * 100) / 100;
}

export function isVerifiedFunctionalSplit(split: FunctionalSplit): boolean {
  return Math.abs(functionalSplitTotal(split) - 100) <= 0.02;
}

export function buildFunctionalAllocationDraft(
  split: FunctionalSplit,
  latestGross: number,
  periodLabel: string,
  orgName?: string | null,
): SpendingLiveDraftPayload {
  const org = orgName?.trim() || 'Organization';
  const citations = [
    `Pay period: ${periodLabel} · Gross payroll: ${fmtDollars(latestGross)}`,
    `Program Services (Part IX Col B): ${split.programPct}% (${fmtDollars((latestGross * split.programPct) / 100)})`,
    `Management and General (Part IX Col C): ${split.adminPct}% (${fmtDollars((latestGross * split.adminPct) / 100)})`,
    `Fundraising (Part IX Col D): ${split.fundraisingPct}% (${fmtDollars((latestGross * split.fundraisingPct) / 100)})`,
  ];
  const fallbackBody = [
    `${org} Form 990 Part IX Functional Payroll Allocation Note`,
    '',
    `Period reviewed: ${periodLabel} | Gross payroll: ${fmtDollars(latestGross)}.`,
    `Verified 100% functional split: ${split.programPct}% Program Services, ${split.adminPct}% Management and General, ${split.fundraisingPct}% Fundraising.`,
    'Prepared for audit trail documentation and Form 990 Part IX functional expense schedules.',
  ].join('\n');

  return {
    id: `payroll-functional-note-${periodLabel.replace(/\s+/g, '-').toLowerCase()}`,
    kind: 'donor_brief',
    artifactKind: 'board-memo',
    eyebrowLabel: 'Form 990 Part IX Allocation',
    bodyLabel: 'Functional Expense Split',
    domainLabel: 'Finances',
    accentHex: FINANCE_GREEN_HEX,
    title: 'Form 990 Functional Payroll Allocation Note',
    audienceLabel: 'Audit File and Finance Committee',
    subject: `Functional payroll allocation (${periodLabel})`,
    initialBody: fallbackBody,
    fallbackBody,
    prompt: `Write a Form 990 Part IX Functional Allocation methodology memo for ${org} (${periodLabel}, gross ${fmtDollars(latestGross)}): ${split.programPct}% Program, ${split.adminPct}% Admin, ${split.fundraisingPct}% Fundraising. Never use em dashes.`,
    citations,
    autoStream: true,
  };
}

export type WorkbenchRequestRow = ExpenseRequestRow & {
  description?: string | null;
  category?: string | null;
  notes?: string | null;
  review_notes?: string | null;
};

export function buildSpendDecisionNoteDraft(
  req: WorkbenchRequestRow,
  decisionNote: string,
  orgName?: string | null,
): SpendingLiveDraftPayload {
  const org = orgName?.trim() || 'Finance Leadership';
  const item = req.description?.trim() || `Request ${req.id}`;
  const amtText = fmtMinorCents(req.amount, 'USD');
  const noteText =
    decisionNote.trim() || req.review_notes?.trim() || 'Reviewed against current program budget.';
  const citations = [
    `Request item: ${item}`,
    `Amount: ${amtText} · Status: ${req.status}`,
    `Review note: ${noteText}`,
  ];
  const fallbackBody = [
    `Team Spend Request Update: ${item}`,
    '',
    `Decision status: ${req.status.toUpperCase()} for ${amtText}.`,
    `Reviewer note: ${noteText}`,
    '',
    `Recorded by ${org} in the Team Spend Request Desk.`,
  ].join('\n');

  return {
    id: `requests-decision-note-${req.id}`,
    kind: 'stewardship_note',
    artifactKind: 'workspace-draft',
    eyebrowLabel: 'Team Spend Decision',
    domainLabel: 'Finances',
    accentHex: FINANCE_GREEN_HEX,
    title: `Spend Decision Note: ${item}`,
    audienceLabel: 'Requesting Staff Member',
    subject: `Spend request decision (${req.status}): ${item}`,
    initialBody: fallbackBody,
    fallbackBody,
    prompt: `Draft a clear team spend request decision note from ${org} for "${item}" (${amtText}), current status ${req.status}, with reviewer note: "${noteText}". Do not use em dashes.`,
    citations,
    autoStream: true,
  };
}
