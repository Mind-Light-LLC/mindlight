/**
 * Read-only case-work specialists offered to the aware loop (four-room product).
 * Spread into `SPECIALIST_TOOL_SPECS`. The tool exists for a turn only when the org
 * has `cases.card_grid` on (`phil/lib/deps.ts` `seesSkill`).
 */

interface CaseSpecialistToolSpec {
  toolName: string;
  description: string;
}

export const CASE_SPECIALIST_TOOL_SPECS: Readonly<Record<string, CaseSpecialistToolSpec>> = {
  case_desk: {
    toolName: 'list_cases_needing_attention',
    description:
      "List the residents and households that need a caseworker now, from the caller's " +
      'own caseload (or the whole agency when they own no cases): unanswered resident ' +
      'texts, overdue or due-soon checklist items, payments waiting for Finance, and ' +
      'proofs of eligibility waiting for approval or about to expire. Mention ' +
      '"verification queue" in `request` to list only the proofs. Read only; it ' +
      'changes nothing. Pass the question in `request`.',
  },
};
