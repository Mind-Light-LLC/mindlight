/**
 * Programs edits Phil stages and a person approves (area cell
 * UPKEEP-PHIL-EDIT-PROGRAMS, 2026-11-25). Each name matches its Edge
 * declaration in `supabase/functions/_shared/lam/tools/programs.ts`.
 * Every handler refuses unless it runs from the approve path.
 * No `any`, no em dashes.
 */

import type { AssistantActionHandler } from '../../../assistantActionsTypes';
import { addBudgetLine, updateBudgetLine } from './budgetLines';
import { enrollPerson, recordService } from './caseSpine';
import { setProgramStatus } from './programStatus';
import { updateProgram } from './programUpdate';

export const programEditHandlers: Record<string, AssistantActionHandler> = {
  program_update: updateProgram,
  program_set_status: setProgramStatus,
  program_budget_line_add: addBudgetLine,
  program_budget_line_update: updateBudgetLine,
  program_enroll_person: enrollPerson,
  program_record_service: recordService,
};
