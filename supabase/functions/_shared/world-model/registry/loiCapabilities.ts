/**
 * LOI write capabilities: the grant-application "folder" + grounded LOI `.docx`
 * action space. The second `access: 'write'` capability cluster in the catalog
 * (after `writeCapabilities.ts`), declared for the LOI vertical's in-turn ACTION
 * tools.
 *
 *   create-application-folder: stage creation of a grant-application folder
 *                              (a `nonprofit_grant_applications` scaffold row)
 *                              for an opportunity.
 *   generate-loi-docx:         stage generation of a grounded LOI `.docx` for an
 *                              application.
 *
 * Both are `scope: 'workspace'`, `domain: 'grants'`, `access: 'write'`.
 *
 * STAGING ONLY in this slice. The capability `name` is the SAME stable string the
 * staged `TaskActionV1.target` carries and the LAM `WRITE_ACTIONS` allowlist holds
 * (kebab-case, so the staged action resolves to `commits_on_approve` risk), keeping
 * one target identity across stage -> allowlist -> risk -> approval route. The
 * actual write `handler` ships in the separate `2026-06-25-phil-loi-live` slug; this
 * slice NEVER invokes it from the loop, so the handler here is a fail-closed stub
 * that refuses execution (it can never silently write a nonprofit row). These
 * declarations are NOT added to `CAPABILITY_CATALOG` in this slice (no production
 * opt-in); they are surfaced only to the LOI action tools under test.
 *
 * SECURITY: the live handler (the live slug) will be tenant-scoped to
 * `ctx.nonprofitId`; this stub asserts nothing and writes nothing.
 *
 * DEFERRED PAST LAUNCH, 2026-08-17 (launch task T018). The live slug never shipped and
 * the deferral is now deliberate rather than pending. `LoiComposePort` has no production
 * implementation, so the tools cannot be constructed live; both capabilities duplicate
 * surfaces that already work (`grant-save-to-workspace` writes the same
 * `nonprofit_grant_applications` scaffold row, and the live `loi_draft` skill already
 * drafts a cited LOI); and mounting either would widen `PHIL_ACTION_CAPABILITY_NAMES`,
 * which is a reviewed change. The absence is asserted by object in
 * `tests/phil-loi-vertical-deferred.test.ts` (Edge) and
 * `src/api/domains/assistantActions/loiVerticalDeferred.test.ts` (client), so mounting
 * this vertical means deleting an assertion and saying why. Full reasoning and the
 * question to answer first: `docs/product/LAUNCH_READINESS_CHECKLIST.md`.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { Capability, CapabilityHandler } from './types.ts';

/**
 * Fail-closed handler shared by both LOI capabilities in THIS slice. The loop never
 * calls it (the tools STAGE a `commits_on_approve` action and return; the executed
 * write is the separate live slug). If anything does invoke it, it refuses rather
 * than writing, so a capability declared-but-not-yet-implemented can never mutate a
 * nonprofit row by accident.
 */
const loiNotExecutableHandler: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'This LOI action is staged for approval only. Its write handler ships in a later ' +
      'slice and is not executable from this path.',
  });

// ─── create-application-folder (workspace, write) ───────────────────────────

const createApplicationFolder: Capability = {
  name: 'create-application-folder',
  description:
    'Use when an authenticated workspace user asks to start a grant application for an ' +
    'opportunity they are pursuing, for example "set up an application for this grant" or ' +
    '"create a folder for the Hewlett LOI". Stages creation of an application folder (a ' +
    "scaffold the org can then fill in) for the given opportunity, scoped to the caller's " +
    'own workspace. This STAGES the action for the user to approve; it does not create ' +
    'anything until they confirm. Do NOT use it to generate the letter itself (use ' +
    'generate-loi-docx).',
  access: 'write',
  scope: 'workspace',
  domain: 'grants',
  input: {
    type: 'object',
    properties: {
      opportunity_id: {
        type: 'string',
        description: 'The grant opportunity this application folder is for.',
      },
      folder_label: {
        type: 'string',
        description: 'Optional display label for the folder.',
      },
    },
    required: ['opportunity_id'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that an application folder was staged for approval.',
    fields: {
      opportunity_id: { type: 'string' },
      folder_label: { type: 'string' },
      staged: { type: 'boolean' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: loiNotExecutableHandler,
  tags: ['grants', 'loi', 'application'],
};

// ─── generate-loi-docx (workspace, write) ───────────────────────────────────

const generateLoiDocx: Capability = {
  name: 'generate-loi-docx',
  description:
    'Use when an authenticated workspace user asks to draft or generate a Letter of Intent ' +
    '(LOI) for a grant opportunity, for example "write the LOI for this funder" or "generate ' +
    'our letter of intent". Composes a grounded LOI from the org\'s understood data (mission, ' +
    'programs, the website knowledge corpus) and the funder priorities, with honest bracketed ' +
    'placeholders for anything not yet known (the ask amount, the specific outcome, the ' +
    'beneficiary count), and STAGES generation of the `.docx` for the user to approve. It does ' +
    'not fabricate numbers and does not produce the file until the user confirms. Do NOT use ' +
    'it to create the application folder (use create-application-folder).',
  access: 'write',
  scope: 'workspace',
  domain: 'grants',
  input: {
    type: 'object',
    properties: {
      opportunity_id: {
        type: 'string',
        description: 'The opportunity the LOI targets.',
      },
      application_id: {
        type: 'string',
        description: 'Optional existing application folder id to attach the LOI to.',
      },
    },
    required: ['opportunity_id'],
  },
  output: {
    type: 'object',
    description: 'Confirmation that a grounded LOI was staged for approval.',
    fields: {
      opportunity_id: { type: 'string' },
      application_id: { type: 'string' },
      staged: { type: 'boolean' },
    },
  },
  preconditions: { requiresAuth: true },
  handler: loiNotExecutableHandler,
  tags: ['grants', 'loi', 'docx'],
};

/** The LOI write capabilities (folder + grounded LOI `.docx`). Staging only this slice. */
export const LOI_WRITE_CAPABILITIES: readonly Capability[] = Object.freeze([
  createApplicationFolder,
  generateLoiDocx,
]);
