/**
 * Governed safety-net starter descriptors (`views`, `tools`, and `tasks`) for
 * case caseloads, income-band eligibility verifications, proof-locked
 * disbursements, and tamper-evident audit trail receipts.
 *
 * Re-exported by `starterCatalog.ts` while keeping `STARTER_TASKS` pinned to
 * the browser mirror contract.
 */
import type {
  TaskDescriptorV1,
  ToolDescriptorV1,
  ViewDescriptorV1,
  WidgetDescriptorV1,
  WidgetTab,
  WidgetTrigger,
} from './descriptorV1.ts';
import { WIDGET_DESCRIPTOR_VERSION, WIDGET_LARGE_TASK_UNITS } from './descriptorV1.ts';

export type SafetyNetSpecLevel = 'suggest' | 'approve' | 'auto';

export type SafetyNetStarterTask = {
  id: string;
  specRow: string;
  specLevel: SafetyNetSpecLevel;
  descriptor: TaskDescriptorV1;
};

export type SafetyNetStarterEntry<D extends WidgetDescriptorV1 = WidgetDescriptorV1> = {
  id: string;
  minRoleTier: number;
  requiresAssignedCaseAccess?: boolean;
  auditorReadOnly?: boolean;
  descriptor: D;
};

function safetyTask(spec: {
  id: string;
  specRow: string;
  specLevel: SafetyNetSpecLevel;
  title: string;
  tab: WidgetTab;
  trigger: WidgetTrigger;
  reads: string[];
  actions: string[];
  summary: string;
  large?: boolean;
}): SafetyNetStarterTask {
  return {
    id: spec.id,
    specRow: spec.specRow,
    specLevel: spec.specLevel,
    descriptor: {
      version: WIDGET_DESCRIPTOR_VERSION,
      kind: 'task',
      title: spec.title,
      tab: spec.tab,
      trigger: spec.trigger,
      reads: spec.reads,
      actions: spec.actions,
      forbids: [
        'send_email',
        'send_sms',
        'post_publicly',
        'move_money',
        'delete_records',
        'read_confidential_notes',
      ],
      defaultLevel: spec.specLevel === 'suggest' ? 'suggest' : 'approve',
      units: spec.large ? WIDGET_LARGE_TASK_UNITS : 1,
      summary: spec.summary,
    },
  };
}

export const SAFETY_NET_STARTER_VIEWS: readonly SafetyNetStarterEntry<ViewDescriptorV1>[] = [
  {
    id: 'active-cases-caseload',
    minRoleTier: 4,
    requiresAssignedCaseAccess: true,
    descriptor: {
      version: WIDGET_DESCRIPTOR_VERSION,
      kind: 'view',
      title: 'Active household caseload',
      tab: 'programs',
      mark: 'bars',
      dataset: 'cases_caseload',
      aggregation: 'count',
      groupBy: 'status',
      metric: 'enrolled_count',
      window: 'all_active',
      span: 'standard',
      detailLevel: 'summary',
      filters: [],
      summary:
        'Active case intakes and household assignments by status without confidential notes.',
    },
  },
  {
    id: 'income-band-verifications',
    minRoleTier: 4,
    auditorReadOnly: true,
    descriptor: {
      version: WIDGET_DESCRIPTOR_VERSION,
      kind: 'view',
      title: 'Income band verifications',
      tab: 'verification',
      mark: 'meters',
      dataset: 'eligibility_verifications',
      aggregation: 'ratio',
      groupBy: 'tier',
      metric: 'amount',
      window: 'next_90_days',
      span: 'standard',
      detailLevel: 'summary',
      filters: [],
      summary: 'Eligibility band coverage and good-through windows without raw bank or tax PII.',
    },
  },
  {
    id: 'proof-locked-disbursements',
    minRoleTier: 2,
    auditorReadOnly: true,
    descriptor: {
      version: WIDGET_DESCRIPTOR_VERSION,
      kind: 'view',
      title: 'Proof-locked disbursements',
      tab: 'financials',
      mark: 'table',
      dataset: 'proof_locked_disbursements',
      aggregation: 'sum',
      groupBy: 'status',
      metric: 'amount',
      window: 'this_month',
      span: 'wide',
      detailLevel: 'summary',
      filters: [],
      summary: 'Disbursements held behind verification proof and dual-control human approval.',
    },
  },
  {
    id: 'audit-trail-receipts',
    minRoleTier: 2,
    auditorReadOnly: true,
    descriptor: {
      version: WIDGET_DESCRIPTOR_VERSION,
      kind: 'view',
      title: 'Audit trail receipts',
      tab: 'verification',
      mark: 'table',
      dataset: 'audit_trail_receipts',
      aggregation: 'count',
      groupBy: 'status',
      metric: 'amount',
      window: 'fiscal_year',
      span: 'wide',
      detailLevel: 'summary',
      filters: [],
      summary: 'Tamper-evident verification and approval receipt digests for compliance review.',
    },
  },
];

export const SAFETY_NET_STARTER_TOOLS: readonly SafetyNetStarterEntry<ToolDescriptorV1>[] = [
  {
    id: 'case-staged-intake-board',
    minRoleTier: 4,
    requiresAssignedCaseAccess: true,
    descriptor: {
      version: WIDGET_DESCRIPTOR_VERSION,
      kind: 'tool',
      title: 'Case intake review board',
      tab: 'programs',
      part: 'staged_records',
      config: {},
    },
  },
  {
    id: 'caseworker-confidential-notes',
    minRoleTier: 4,
    requiresAssignedCaseAccess: true,
    descriptor: {
      version: WIDGET_DESCRIPTOR_VERSION,
      kind: 'tool',
      title: 'Assigned caseworker notes',
      tab: 'programs',
      part: 'confidential_notes',
      config: {},
    },
  },
];

export const SAFETY_NET_STARTER_TASKS: readonly SafetyNetStarterTask[] = [
  safetyTask({
    id: 'triage-case-intakes',
    specRow: 'Programs',
    specLevel: 'approve',
    title: 'Review new case intakes',
    tab: 'programs',
    trigger: { event: 'case.intake_submitted' },
    reads: ['nonprofit_programs.name', 'nonprofit_programs.status'],
    actions: ['program-list', 'team-list', 'member-task-assign'],
    summary: 'Stages a triage assignment for an authorized caseworker when intake arrives.',
  }),
  safetyTask({
    id: 'renew-expiring-verifications',
    specRow: 'Compliance',
    specLevel: 'approve',
    title: 'Renew expiring eligibility proofs',
    tab: 'verification',
    trigger: { event: 'verification.expiring' },
    reads: ['nonprofit_programs.name', 'nonprofit_programs.status'],
    actions: ['program-list', 'team-list', 'member-task-assign'],
    summary: 'Flags household verifications nearing their good-through date for recertification.',
  }),
  safetyTask({
    id: 'flag-proof-completed-verifications',
    specRow: 'Compliance',
    specLevel: 'suggest',
    title: 'Check completed verification proofs',
    tab: 'verification',
    trigger: { event: 'verification.proof_completed' },
    reads: ['nonprofit_programs.status', 'nonprofit_funds.restriction_type'],
    actions: ['program-list', 'financial-funds'],
    summary: 'Summarizes newly completed verification bands ready for human eligibility sign-off.',
  }),
  safetyTask({
    id: 'review-proof-locked-disbursements',
    specRow: 'Finance',
    specLevel: 'approve',
    title: 'Flag proof-locked disbursements',
    tab: 'financials',
    trigger: { event: 'disbursement.proof_locked' },
    reads: ['financial_transactions.amount', 'nonprofit_funds.balance'],
    actions: ['financial-funds', 'financial-transactions', 'team-list', 'member-task-assign'],
    summary: 'Queues proof-locked disbursements for dual-approver review without moving money.',
  }),
];

export const SAFETY_NET_STARTER_WIDGETS: readonly SafetyNetStarterEntry[] = [
  ...SAFETY_NET_STARTER_VIEWS,
  ...SAFETY_NET_STARTER_TOOLS,
  ...SAFETY_NET_STARTER_TASKS.map((entry) => ({
    id: entry.id,
    minRoleTier: entry.descriptor.tab === 'financials' ? 2 : 4,
    requiresAssignedCaseAccess: entry.id === 'triage-case-intakes',
    auditorReadOnly: entry.id !== 'triage-case-intakes',
    descriptor: entry.descriptor,
  })),
];
