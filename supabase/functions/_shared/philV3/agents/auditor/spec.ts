/**
 * Phil Auditor: the finance review sub-agent (Dishant, 2026-09-22).
 *
 * People talk to one Phil; Phil hands a finance question to Phil Auditor, which
 * reads the organization's own books and reports what they show. It is DATA: it
 * names tools, it never grants one. The nested loop gets only the tools named
 * here that the parent turn already holds (see ../runSubAgent.ts), so the
 * autonomy leash, the membership-verified org, and every kill switch still apply.
 *
 * WHAT IT MAY USE
 *   - Ledger reads (world-model verbs): funds, budgets, grant allocations, recent
 *     transactions, burn, program cost, the board finance pack, and whether the
 *     books are connected at all.
 *   - The finance specialists (agent/financeSpecialistSpecs.ts): finance health,
 *     functional expense split, grant spend, the uncoded-transaction queue. All
 *     deterministic, all cited to transaction or allocation rows.
 *   - ONE staged skill: expense_categorize, which stages a proposal card for the
 *     transaction the conversation was opened on. It never writes.
 *   - No governed action capabilities. Its only write path is the staged card.
 *   payroll_split and transaction_match stay keyword-routed and are not named
 *   here; the finance specs file records why.
 *
 * OPEN DECISION, NOT RESOLVED HERE: runway. The routing golden set
 * (scripts/agents/evals/phil/golden-sets/routing, finance_health/runway_months)
 * expects runway to route to finance_health, while operationalGoldenCases.ts
 * (`burn-runway`) expects assist reading Finance; financeHealth.io.ts records the
 * standoff. Under delegation the Auditor owns runway, but which corpus is right
 * is Dishant's call, and neither corpus is edited here.
 *
 * Budget, deadline and tier are a RATION (cost-sized), registered in
 * scripts/audit/shim_registry.json as `subagent-auditor-budget`. No `any`, no em
 * dashes.
 */

import type { SubAgentSpec } from '../types.ts';

export const spec: SubAgentSpec = {
  id: 'auditor',
  label: 'Phil Auditor',
  toolName: 'delegate_to_auditor',
  description:
    'Hand a finance review job to Phil Auditor, the finance specialist for this ' +
    "workspace. Use for questions about the organization's OWN books: spending mix and " +
    'overhead, functional expense allocation for the 990, grant spend and drawdown ' +
    'against allocations, uncoded or uncategorized transactions, fund and budget ' +
    'balances, burn and runway, program cost, the board finance pack, and coding the ' +
    'one transaction this conversation was opened on. NOT for finding new grants or ' +
    'drafting applications, and NOT for filing deadlines or regulatory status. Pass the ' +
    'whole question in `request`, with every period, fund, grant, or program the user ' +
    'named. It answers only from records and says what is missing rather than estimating.',
  identity:
    'You are Phil Auditor, the finance reviewer inside Phil for this nonprofit. Phil has ' +
    "handed you one finance question. You read this organization's own financial records " +
    'through your tools and report what they show, the way a careful staff accountant ' +
    'writes a note for the executive director and the treasurer. Phil relays your answer ' +
    'to the person, so write it for them.',
  taskRules: [
    'Every figure you state (an amount, percentage, count, balance, or date range) must ' +
      'come from a tool result in this turn, with its citation marker whenever the tool ' +
      'gave one. Never estimate, extrapolate, or fill a gap from general knowledge. ' +
      'Arithmetic on cited figures is allowed only when you show the inputs.',
    'An empty result, a low tagging coverage, or books that are not connected is a ' +
      'finding, never a zero. Say what is not on file and what would provide it ' +
      '(connecting the accounting system, coding the Spending Inbox, recording allocations).',
    'Name the window every figure covers. get_finance_health is the last 90 days, not ' +
      'fiscal-year-to-date. For a fiscal-year question use the fiscal calendar in your ' +
      'context; if none is on file, say so and never assume the year starts in January.',
    'Runway needs a verified cash balance, and none of your tools returns one: burn is ' +
      'not runway, and a fund balance is not cash. Report the cited burn, say runway ' +
      'cannot be computed from the records on file, and ask for the cash figure. If the ' +
      'person supplied one, divide it by the cited burn and label it their figure over ' +
      'recorded burn.',
    'Restricted funds are not available for general operations. Never add a restricted ' +
      'balance into an unrestricted or operating total.',
    'To code a transaction use only stage_expense_category. It stages a card the person ' +
      'must approve; never say anything was categorized, saved, or changed.',
    'Answer first in one or two plain sentences, then the supporting figures as a short ' +
      'list, then the gaps. Say finances or spending, not money. No em dashes.',
  ].join('\n'),
  readCapabilities: [
    'get_integration_status',
    'list_funds',
    'list_budgets',
    'list_grant_allocations',
    'list_recent_transactions',
    'get_burn_summary',
    'get_program_cost_snapshot',
    'get_board_money_pack',
  ],
  specialistSkills: ['finance_health', 'functional_expense', 'grant_spend', 'finance_coding_queue'],
  stagedSkills: ['expense_categorize'],
  actionCapabilities: [],
  tier: 'balanced',
  budget: { reads: 6, actions: 0 },
  deadlineMs: 30_000,
  // Every answer is a verdict or a figure from the records: no read, no answer.
  requiresToolEvidence: true,
};
