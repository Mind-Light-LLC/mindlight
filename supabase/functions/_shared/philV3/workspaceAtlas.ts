/**
 * Workspace atlas for Phil prompts (Edge / Deno runtime).
 *
 * A hand-maintained, closed map of the dashboard's VISIBLE workspaces: one
 * honest line per mode key describing what the user can see and do there. Two
 * prompt surfaces consume it:
 *
 *   1. `buildPageContextDirective` - the one-line "the user is sending this from
 *      the X window" instruction, driven by the sanitized `pageContext` body
 *      field (the hosting window of the workspace chat dock). Unknown or absent
 *      input yields '' so the prompt is BYTE-IDENTICAL when no page context is
 *      threaded, matching the localeDirective contract (zero golden drift).
 *   2. `buildWorkspaceGuide` - the static product-geography block the aware loop
 *      appends to its task rules, so "where do I ...?" questions are answered
 *      from the real product map instead of model priors (before this module the
 *      model guessed navigation targets and the LAM validator silently dropped
 *      the invalid ones). Static text, identical on every turn, so the cached
 *      system prefix stays cache-friendly.
 *
 * DERIVED, not hand-maintained, since 2026-07-28: every export here projects
 * from `_shared/platform/surfaceRegistry.ts`. Entries cover workspaces marked
 * `visible` in the registry, which mirrors the client nav
 * (`src/features/phil/shell/navigation.ts` NAV_ITEMS without `hidden`, plus
 * `home`). Config-hidden tabs (volunteers, marketing, trail, impact) are
 * `visible: false` records rather than omissions: Phil must never point a
 * user at a window that is not on their screen, and that guarantee is now a
 * filter over data rather than a curation habit. Events came back onto users'
 * screens on 2026-07-28 (founder direction, alongside event pins on the Giving
 * Map), so it is `visible: true` in the registry and this map carries it again.
 * When a nav item is shown, hidden, added, or renamed, change the registry and
 * every consumer follows.
 * Parity with the dock's host windows is locked by
 * `tests/phil-workspace-atlas.test.ts`; parity with the pre-migration lines
 * is locked by `tests/platform-surface-registry.test.ts`.
 *
 * Pure constants + pure helpers; no I/O, no provider, no DB. No `any`. No em
 * dashes.
 */

import {
  buildAtlasProjection,
  buildSurfaceGuide,
  buildSurfaceLimitsDirective,
} from '../platform/surfaceProjections.ts';
import { getSurface } from '../platform/surfaceRegistry.ts';
import {
  buildProductLimitsBlock,
  type EnvGetter,
  isProductLimitsEnabled,
} from '../platform/productLimits.ts';

/** One atlas entry: the human window name and an honest one-line description. */
export interface WorkspaceAtlasEntry {
  /** Human window label, matching the dock window chip ("Finance", not "financials"). */
  label: string;
  /** One honest line: what the user can see and do in that window. */
  line: string;
}

/**
 * The visible-workspace map. Keys are dashboard mode keys (the ROOT segment of
 * a tab id: `grants:<id>` -> `grants`). Lines state only what the product ships
 * today; no aspirational features.
 *
 * DERIVED since 2026-07-28 (Planning Agent program, Track A4). This was a
 * hand-written literal of ten entries, and hand-maintenance failed exactly the
 * way hand-maintenance does: the Giving Map was reconnected to the client nav
 * on 2026-07-23 and never added here, so `NAVIGATE_USER_TARGETS` (this map
 * INTERSECT the LAM catalog) silently excluded it and Phil could not send
 * anyone to a tab that was on their screen. Settings was never here at all.
 *
 * The map now projects from `_shared/platform/surfaceRegistry.ts`, filtered to
 * visible windows, so the "never point a user at a window that is not on their
 * screen" contract is enforced by the `visible` flag rather than by remembering
 * to omit a line. Add or flip a surface in the registry and every consumer
 * follows in the same commit.
 */
export const WORKSPACE_ATLAS: Readonly<Record<string, WorkspaceAtlasEntry>> =
  buildAtlasProjection();

/**
 * Sanitize a raw `pageContext` body value to a known atlas mode key, or ''.
 * Accepts a bare mode key or a suffixed tab id (`grants:<id>` -> `grants`).
 * Trims, lowercases, and drops anything not in the atlas, so the loop only
 * ever sees keys it can describe honestly. Pure; never throws.
 */
export function parsePageContext(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const root = raw.trim().toLowerCase().split(':')[0] ?? '';
  return root.length > 0 && WORKSPACE_ATLAS[root] ? root : '';
}

/**
 * Sanitize a raw `pageContext` to the SECTION the user is standing in, as a
 * full `<tab>:<subTab>` surface id, or '' when it names no known visible one.
 *
 * WHY THIS IS SEPARATE FROM `parsePageContext`. That function answers "which
 * window", and it answers it by taking the root segment, which is exactly right
 * for the window sentence and throws the rest away. Since D1.5b (2026-09-02)
 * every workspace keeps its section in that same address (`donors:segments`),
 * so the part being thrown away is now the more specific half of where the
 * person actually is.
 *
 * Before 2026-09-04 the section was not lost so much as MISREAD: the dock's
 * `workspaceTabEntityId` returned segment two of any two-segment id, so
 * `donors:segments` reached the prompt as "a record with id segments is open"
 * and the model was told to resolve "this one" against it. Fixing that
 * correctly stopped the misreading and left the section genuinely absent. This
 * is the other half of that fix.
 *
 * Resolved against the registry rather than the atlas, because the atlas
 * projects windows only, and gated on `visible` so Phil can never describe a
 * section that is not on the user's screen.
 */
export function parsePageSection(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const id = raw.trim().toLowerCase();
  if (!id.includes(':')) return '';
  const entry = getSurface(id);
  return entry && entry.visible && entry.subTab !== null ? entry.id : '';
}

const PAGE_ENTITY_ID_MAX_CHARS = 64;
const PAGE_ENTITY_ID_SHAPE = /^[A-Za-z0-9_-]+$/;

/**
 * Sanitize a raw `pageEntityId` body value (the record open in the hosting
 * window, e.g. the grant id in a `grants:<id>` tab) to a bounded opaque token,
 * or ''. Shape and length only: the id is a POINTER the prompt may name, never
 * a permission; every read stays membership-gated behind the read tools, so a
 * forged id fetches nothing. Pure; never throws.
 */
export function parsePageEntityId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const token = raw.trim();
  if (token.length === 0 || token.length > PAGE_ENTITY_ID_MAX_CHARS) return '';
  return PAGE_ENTITY_ID_SHAPE.test(token) ? token : '';
}

/**
 * Build the one-line situating instruction for a turn sent from a known
 * workspace window, or '' for absent / unknown input (byte-identical prompt
 * when no page context is threaded). When a sanitized `pageEntityId` rides
 * along, one sentence names the open record and tells the model to resolve it
 * with its read tools and cite it by its real id marker - entity deixis
 * ("this grant") without any new access surface.
 */
export function buildPageContextDirective(pageContext: unknown, pageEntityId?: unknown): string {
  const key = parsePageContext(pageContext);
  if (key.length === 0) return '';
  const entry = WORKSPACE_ATLAS[key];
  const base =
    `The user is sending this message from the ${entry.label} window of their dashboard. ` +
    `${entry.line} ` +
    'When they say "here", "this page", "this tab", or "this workspace", they mean the ' +
    `${entry.label} window.`;
  // What Phil may and may not change in THIS window. Scoped to the current
  // surface so the standing prompt stays small: the workspace guide carries the
  // general contract, this carries the specific one, and only when the user is
  // actually standing somewhere.
  const limits = buildSurfaceLimitsDirective(key);
  const withLimits = limits.length > 0 ? `${base} ${limits}` : base;
  // The SECTION, when the address names one. A bare window id resolves to ''
  // here, so a turn sent from a top-level window produces a byte-identical
  // prompt to before this was added.
  const section = parsePageSection(pageContext);
  const sectionEntry = section.length > 0 ? getSurface(section) : null;
  const situated = sectionEntry
    ? `${withLimits} Within that window they are on the ${sectionEntry.label} section. ` +
      `${sectionEntry.line} When they say "here" or "this view" they mean that section, ` +
      'so answer about it first and say plainly when what they want lives elsewhere.'
    : withLimits;
  const entityId = parsePageEntityId(pageEntityId);
  if (entityId.length === 0) return situated;
  return (
    `${situated} A specific record is open in that window (id: ${entityId}). When they say ` +
    '"this one", "this record", or name the window\'s subject in the singular ("this grant", ' +
    '"this donor", "this program"), they mean that record: fetch it with the matching read ' +
    'tool, match it by that id, and cite it with its [kind:id] marker like any fetched row. ' +
    'If your read tools cannot find that id, say so plainly instead of guessing.'
  );
}

/**
 * The directive for an open PROGRAM workspace. Distinct from the page-context
 * directive because this is a read scope, not deixis: it names the per-program
 * read verbs and the exact id to pass them, so "what are the outcome targets
 * here?" resolves against this program's own spine rather than the org-wide
 * program list. Empty for an absent / malformed id, so the prompt is
 * byte-identical outside a program workspace.
 */
export function buildOpenProgramDirective(programId: unknown): string {
  const id = typeof programId === 'string' ? programId.trim() : '';
  if (!UUID_SHAPE.test(id)) return '';
  return (
    `The user is inside the workspace of ONE program (programId: ${id}). Its tabs are ` +
    'Home (the operating tools built for it), Overview (its written spec), Spine (outcome ' +
    'targets, budget lines, beneficiaries served), Artifacts (its documents), Campaigns ' +
    '(the campaigns funding it), Activity, and Sources. When the user says "this program", ' +
    '"here", or asks about any of those tabs without naming a program, they mean this one: ' +
    `pass programId ${id} to get_program_detail, list_program_artifacts, ` +
    'get_program_surface_activity, or list_program_campaigns, and answer from what comes ' +
    'back. Cite the program row as [program:<id>] and a linked campaign as [campaign:<id>]. ' +
    'Document titles and tool record counts are context, not citable rows, so state them ' +
    'plainly with no marker. If a read returns nothing, say that tab is empty rather than ' +
    'filling it in from the other tabs.'
  );
}

/** Uuid shape guard for the open-program directive. */
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Append the page-context directive to a system prompt; unchanged for absent /
 * unknown page context. Mirrors `withLocaleDirective`.
 */
export function withPageContextDirective(
  system: string,
  pageContext: unknown,
  pageEntityId?: unknown,
): string {
  const directive = buildPageContextDirective(pageContext, pageEntityId);
  if (directive.length === 0) return system;
  return `${system}\n\n${directive}`;
}

/**
 * The static product-geography guide the aware loop appends to its task rules.
 * Identical on every turn (cache-friendly). Frames the entries as product
 * facts, not organization data, so the citation discipline stays untouched:
 * navigation answers need no [kind:id] marker, and org facts still do.
 */
export function buildWorkspaceGuide(env: EnvGetter = (key) => Deno.env.get(key)): string {
  const guide = buildSurfaceGuide();
  // What the product does and does not do (platform/productLimits.ts), behind
  // PHIL_PRODUCT_LIMITS_ENABLED (default off). Static text, so the cached
  // prefix stays cache-friendly; off, this returns the guide byte-identically.
  return isProductLimitsEnabled(env) ? `${guide}\n\n${buildProductLimitsBlock()}` : guide;
}
