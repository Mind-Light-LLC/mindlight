/**
 * Phil tool declarations: Programs. One `PhilToolDecl` per tool; see `types.ts`.
 *
 * Edit tools carry a `change` spec (the from -> to card and its tenant-scoped
 * current-value read). The visibility toggle is a world-model write; the
 * program edits below (area cell UPKEEP-PHIL-EDIT-PROGRAMS, 2026-11-25) are
 * staged here and written by the client Programs handlers
 * (`src/api/domains/assistantActions/handlers/programEdits/`) only after a
 * person approves the card. One tool per action, each with its own card, and
 * only what a person can already do by hand. Every column named below was
 * verified live on 2026-11-25. No `any`, no em dashes.
 */

import type { ChangeScalar } from '../../world-model/registry/staleCheck.ts';
import { card, shownOrHidden, type PhilToolDecl } from './types.ts';
import {
  programBudgetLineAdd,
  programBudgetLineUpdate,
  programEnrollPerson,
  programRecordService,
  programSetStatus,
  programUpdate,
} from './programs/programEditCapabilities.ts';

/** Plain wording for a text value; blank reads as "Blank". */
function textOrBlank(value: ChangeScalar): string {
  return typeof value === 'string' && value.trim() ? value.trim() : 'Blank';
}

/** A program status as the program pages say it. */
function statusWords(value: ChangeScalar): string {
  const s = textOrBlank(value);
  return s === 'Blank' ? s : s.charAt(0).toUpperCase() + s.slice(1);
}

/** Dollars, with cents only when present, the way Finance shows a plan. */
function dollars(value: ChangeScalar): string {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return 'Blank';
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

/** Each editable `program_update` arg and its `nonprofit_programs` column. */
const PROGRAM_COLUMNS: Readonly<Record<string, string>> = {
  name: 'name',
  description: 'description',
  category: 'category',
  location: 'location',
  frequency: 'frequency',
  start_date: 'start_date',
  public_blurb: 'public_blurb',
};

const directory = 'programs:directory';

// prettier-ignore
export const PROGRAM_TOOLS: readonly PhilToolDecl[] = [
  { name: 'program-create', card: card('Create Program', 'programs', 'programs', 'form'), pillars: ['programs'] },
  {
    name: 'set_program_public_visibility',
    card: card('Update Program Public Visibility', 'programs', 'discovery-map', 'form'),
    pillars: ['programs'],
    surface: { surfaceId: 'discovery-map:public-profile', level: 'confirm', executor: 'world_model' },
    change: {
      fields: [{ key: 'show_in_public_profile', label: 'Program on the public profile', format: shownOrHidden }],
      unchanged: 'The program itself stays the same.',
      current: { table: 'nonprofit_programs', idArg: 'program_id', columns: { show_in_public_profile: 'show_in_public_profile' } },
    },
  },
  { name: 'program-artifact-approve', card: card('Approve Program Artifact', 'programs', 'programs', 'form') },
  { name: 'program-artifact-publish', card: card('Publish Program Artifact', 'programs', 'programs', 'form') },
  {
    name: 'program_update',
    card: card('Edit Program', 'programs', 'programs', 'form'),
    pillars: ['programs'],
    offered: true,
    capability: programUpdate,
    stageTier: 2, gate: { feature: 'programs', level: 'approve' }, pack: 'programs',
    keywords: ['rename', 'name', 'description', 'location', 'category', 'frequency', 'weekly', 'start date', 'blurb'],
    surface: { surfaceId: directory, level: 'approve', executor: 'assistant_action' },
    change: {
      fields: [
        { key: 'name', label: 'Name', format: textOrBlank },
        { key: 'description', label: 'Description', format: textOrBlank },
        { key: 'category', label: 'Category', format: textOrBlank },
        { key: 'location', label: 'Location', format: textOrBlank },
        { key: 'frequency', label: 'How often', format: textOrBlank },
        { key: 'start_date', label: 'Start date', format: textOrBlank },
        { key: 'public_blurb', label: 'Public blurb', format: textOrBlank },
      ],
      unchanged: 'Only this program changes. Its status, people, services and budget stay the same.',
      current: { table: 'nonprofit_programs', idArg: 'program_id', columns: PROGRAM_COLUMNS },
    },
  },
  {
    name: 'program_set_status',
    card: card('Change Program Status', 'programs', 'programs', 'form'),
    pillars: ['programs'],
    offered: true,
    capability: programSetStatus,
    stageTier: 2, gate: { feature: 'programs', level: 'approve' }, pack: 'programs',
    keywords: ['pause', 'paused', 'resume', 'status', 'planning', 'active', 'reactivate'],
    surface: { surfaceId: directory, level: 'approve', executor: 'assistant_action' },
    change: {
      fields: [{ key: 'status', label: 'Status', format: statusWords }],
      unchanged: 'Only the status changes. The program, its people and its records stay as they are.',
      current: { table: 'nonprofit_programs', idArg: 'program_id', columns: { status: 'status' } },
    },
  },
  {
    name: 'program_enroll_person',
    card: card('Enroll in Program', 'programs', 'programs', 'form'),
    pillars: ['programs'],
    offered: true,
    capability: programEnrollPerson,
    stageTier: 4, gate: { feature: 'programs', level: 'approve' }, pack: 'programs',
    keywords: ['enroll', 'enrollment', 'waitlist', 'sign up', 'refer', 'referral'],
    surface: { surfaceId: directory, level: 'approve', executor: 'assistant_action' },
  },
  {
    name: 'program_record_service',
    card: card('Record Service Delivered', 'programs', 'programs', 'form'),
    pillars: ['programs'],
    offered: true,
    capability: programRecordService,
    stageTier: 4, gate: { feature: 'programs', level: 'approve' }, pack: 'programs',
    keywords: ['record', 'log', 'session', 'service', 'delivered', 'served', 'meals', 'visit'],
    surface: { surfaceId: directory, level: 'approve', executor: 'assistant_action' },
  },
  {
    name: 'program_budget_line_add',
    card: card('Add Program Budget Line', 'programs', 'financials', 'form'),
    pillars: ['programs', 'finance'],
    offered: true,
    capability: programBudgetLineAdd,
    stageTier: 2, gate: { feature: 'financials', level: 'approve' }, pack: 'finances',
    keywords: ['budget', 'budget line', 'plan', 'planned'],
    surface: { surfaceId: 'programs:budgets', level: 'approve', executor: 'assistant_action' },
  },
  {
    name: 'program_budget_line_update',
    card: card('Edit Program Budget Line', 'programs', 'financials', 'form'),
    pillars: ['programs', 'finance'],
    offered: true,
    capability: programBudgetLineUpdate,
    stageTier: 2, gate: { feature: 'financials', level: 'approve' }, pack: 'finances',
    keywords: ['budget line', 'planned amount', 'raise', 'cut', 'lower', 'increase'],
    surface: { surfaceId: 'programs:budgets', level: 'approve', executor: 'assistant_action' },
    change: {
      fields: [{ key: 'planned_amount', label: 'Planned amount', format: dollars }],
      unchanged: 'Only this budget line changes. It is a plan: no money moves and no other line changes.',
      current: { table: 'budget_line_items', idArg: 'line_item_id', columns: { planned_amount: 'planned_amount' } },
    },
  },
];
