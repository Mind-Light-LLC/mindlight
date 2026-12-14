/**
 * Phil tool declarations: Organization and people. One `PhilToolDecl` per tool; see `types.ts`.
 *
 * Edit tools carry a `change` spec (the from -> to card and its tenant-scoped
 * current-value read) and their surface write. The three at the end (area cell
 * PHIL-EDIT-ORG-PEOPLE) run on the client after approval
 * (`src/api/domains/assistantActions/handlers/orgPeopleEdits/`); their
 * capabilities live in `orgPeople/capabilities.ts`.
 *
 * The organization profile is edited from the Giving Map public profile, not
 * Settings (founder decision recorded on `settings:public-profile`), so that is
 * its surface. Mission, pillars, aspirations and voice stay on `stage_mission_edit`.
 * No `any`, no em dashes.
 */

import type { Capability } from '../../world-model/registry/types.ts';
import { card, shownOrHidden, type PhilToolChangeField, type PhilToolDecl } from './types.ts';
import {
  ORG_PROFILE_TEXT_FIELDS,
  memberTaskUpdate,
  orgProfileUpdate,
  teamMemberUpdate,
} from './orgPeople/capabilities.ts';
import { memberStatus, plainText, taskStatus } from './orgPeople/format.ts';

const ORG_PROFILE_LABELS: Readonly<Record<keyof typeof ORG_PROFILE_TEXT_FIELDS, string>> = {
  name: 'Organization name',
  tagline: 'Tagline',
  map_sidebar_summary: 'Short description',
  service_geography: 'Where you serve',
  website_url: 'Website',
  facebook_url: 'Facebook',
  instagram_url: 'Instagram',
  linkedin_url: 'LinkedIn',
  twitter_url: 'X (Twitter)',
  video_url: 'Film link',
};

const ORG_PROFILE_KEYS = Object.keys(ORG_PROFILE_LABELS) as Array<keyof typeof ORG_PROFILE_LABELS>;

const ORG_PROFILE_FIELDS: readonly PhilToolChangeField[] = ORG_PROFILE_KEYS.map((key) => ({
  key,
  label: ORG_PROFILE_LABELS[key],
  format: plainText,
}));

/** Each edited arg key reads the column of the same name. */
const sameNameColumns = (keys: readonly string[]): Record<string, string> =>
  Object.fromEntries(keys.map((key) => [key, key]));

const orgRecordExport: Capability = {
  name: 'org_record_export',
  description:
    'Use when a workspace owner or administrator asks to export the portable organization record ' +
    '("export our organization record", "download a portable backup of our org data", "create a full ' +
    'record archive"). Stages the governed export for approval; once approved by an organization owner ' +
    'or admin, exports the complete record bundle with reconciled table counts and a SHA-256 verification digest.',
  access: 'write',
  scope: 'workspace',
  domain: 'general',
  input: {
    type: 'object',
    properties: {
      format: {
        type: 'string',
        enum: ['json'],
        description: 'Portable export manifest format (json).',
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Portable organization record export receipt with SHA-256 digest.',
    fields: {
      sha256: { type: 'string' },
      exportedAt: { type: 'string' },
      message: { type: 'string' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: (_args, _ctx) =>
    Promise.resolve({
      ok: false,
      error:
        'This export is staged for approval only. It runs through the assistantActions handler ' +
        'after an organization admin approves the card.',
    }),
  tags: ['settings', 'organization', 'export'],
};

// prettier-ignore
export const ORG_PEOPLE_TOOLS: readonly PhilToolDecl[] = [
  { name: 'team-invite', card: card('Invite Team Member', 'team', 'team', 'form'), pillars: ['team'] },
  { name: 'member-task-assign', card: card('Assign Team Task', 'team', 'team', 'form'), pillars: ['team'] },
  {
    name: 'set_public_context_enabled',
    card: card('Update Public Organization Visibility', 'settings', 'discovery-map', 'form'),
    pillars: ['settings'],
    surface: { surfaceId: 'discovery-map:live-map', level: 'confirm', executor: 'world_model' },
    change: {
      fields: [{ key: 'enabled', label: 'Organization on the Discovery Map', format: shownOrHidden }],
      unchanged: 'Your profile details stay the same.',
      current: { table: 'nonprofits', idArg: null, columns: { enabled: 'public_context_enabled' } },
    },
  },
  { name: 'stage_mission_seed', card: card('Seed Mission Ledger', 'settings', 'phil', 'draft') },
  { name: 'stage_mission_edit', card: card('Edit Mission Ledger', 'settings', 'phil', 'draft'), pillars: ['settings', 'workspace'] },
  { name: 'mission_seed', card: card('Seed Mission Ledger', 'settings', 'phil', 'draft') },
  { name: 'mission_edit', card: card('Edit Mission Ledger', 'settings', 'phil', 'draft') },
  {
    name: 'org_profile_update',
    card: card('Update Organization Profile', 'settings', 'discovery-map', 'form'),
    pillars: ['settings', 'workspace'],
    offered: true,
    capability: orgProfileUpdate,
    // F3 lists. Leadership only: the `nonprofits` update policy is owner or active org admin.
    stageTier: 1,
    pack: 'core',
    gate: { feature: 'discovery-map', level: 'confirm' },
    keywords: [
      'organization name', 'tagline', 'website', 'short description', 'where we serve',
      'public profile', 'facebook', 'instagram', 'linkedin', 'twitter', 'film', 'video',
    ],
    // confirm: these fields are what the public and funders read about the organization.
    surface: { surfaceId: 'discovery-map:public-profile', level: 'confirm', executor: 'assistant_action' },
    change: {
      fields: ORG_PROFILE_FIELDS,
      unchanged: 'Everything else on your organization profile stays the same.',
      current: { table: 'nonprofits', idArg: null, columns: sameNameColumns(ORG_PROFILE_KEYS) },
    },
  },
  {
    name: 'team_member_update',
    card: card('Update Team Member', 'team', 'team', 'form'),
    pillars: ['team', 'workspace'],
    offered: true,
    capability: teamMemberUpdate,
    // Leadership only, as `can_manage_nonprofit_team_member` requires.
    stageTier: 1,
    pack: 'core',
    gate: { feature: 'team', level: 'confirm' },
    keywords: ['inactive', 'active', 'deactivate', 'reactivate', 'team member status'],
    // confirm: marking someone inactive closes their text threads with Phil.
    // Status only: no form edits another member's job title (a UI gap).
    surface: { surfaceId: 'team:directory', level: 'confirm', executor: 'assistant_action' },
    change: {
      fields: [{ key: 'status', label: 'Status', format: memberStatus }],
      unchanged: 'Their role, permissions and everything else stay the same.',
      current: { table: 'nonprofit_team', idArg: 'member_id', columns: { status: 'status' } },
    },
  },
  {
    name: 'member_task_update',
    card: card('Move Team Task', 'team', 'team', 'form'),
    pillars: ['team', 'workspace'],
    offered: true,
    capability: memberTaskUpdate,
    // Staff move their own tasks (the task policy is assigner or assignee).
    stageTier: 4,
    pack: 'core',
    gate: { feature: 'team', level: 'approve' },
    keywords: ['task', 'done', 'in progress', 'start', 'board', 'reopen'],
    // Stages only, as the Team board moves them; reassign and due date are UI gaps.
    surface: { surfaceId: 'team:directory', level: 'approve', executor: 'assistant_action' },
    change: {
      fields: [{ key: 'status', label: 'Stage', format: taskStatus }],
      unchanged: 'Who has the task, its due date and its notes stay the same.',
      current: { table: 'nonprofit_member_tasks', idArg: 'task_id', columns: { status: 'status' } },
    },
  },
  {
    name: 'org_record_export',
    card: card('Export Organization Record', 'settings', 'settings', 'cta'),
    pillars: ['settings', 'team', 'workspace'],
    offered: true,
    capability: orgRecordExport,
    stageTier: 2,
    pack: 'connectors',
    gate: { feature: 'team', level: 'approve' },
    keywords: [
      'export', 'export record', 'portable export', 'data export',
      'archive', 'backup', 'organization record',
    ],
    surface: { surfaceId: 'team:directory', level: 'approve', executor: 'assistant_action' },
  },
  {
    name: 'org_identity_compliance_stage',
    card: card('Stage Legal & Governance Facts', 'settings', 'verification', 'form'),
    pillars: ['settings', 'compliance', 'team', 'workspace'],
    offered: false,
    stageTier: 2,
    pack: 'grants',
    keywords: [
      'ein', '501c3', 'determination letter', 'bylaws', 'quorum',
      'fiscal year end', 'ruling year', 'legal name', 'board size',
    ],
  },
];
