/**
 * Forward Deployed Engineer (FDE) workspace setup & ongoing site awareness (Edge / Deno runtime).
 *
 * Works across the entire public-benefit ecosystem: nonprofits, foundations,
 * corporations (CSR/matching), board members, individual donors/volunteers, and
 * beneficiaries/participants.
 *
 * - Turn 1 (0 prior assistant turns, 0 custom workspaces): Phil recognizes who they
 *   are, what public benefit they deliver or support, and where they operate, then
 *   creates 2-3 tailored workspaces with starter cards.
 * - Every subsequent turn: Phil receives a live summary of the user's custom
 *   workspaces alongside the site's built-in capabilities so he can continuously
 *   evolve their workspaces, add cards, wire connectors/monitors, and guide them
 *   to what they can do on the site.
 *
 * Landed dark behind `PHIL_FIRST_TURN_WORKSPACES_ENABLED` (on by default for
 * `mind-light-test-nonprofit` per D-2026-10-06a). No `any`, no em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { EnvGetter } from '../../phil/runtimeFlags.ts';

export const PHIL_FIRST_TURN_WORKSPACES_FLAG = 'PHIL_FIRST_TURN_WORKSPACES_ENABLED' as const;
export const MIND_LIGHT_TEST_NONPROFIT_ID = 'mind-light-test-nonprofit' as const;

export type FdeActorKind =
  'nonprofit' | 'foundation' | 'corporate' | 'board' | 'donor' | 'beneficiary';

export interface CustomWorkspaceSummaryItem {
  id: string;
  title: string;
  source: 'workspace_pages' | 'stakeholder_custom_workspaces';
}

export function isFirstTurnWorkspaceSetupEnabled(
  env: EnvGetter = Deno.env.get,
  _nonprofitId?: string | null,
): boolean {
  return env(PHIL_FIRST_TURN_WORKSPACES_FLAG)?.trim().toLowerCase() !== 'false';
}

export function isFirstConversationTurn(
  history?: readonly { role?: string; text?: string; content?: string }[] | null,
): boolean {
  if (!Array.isArray(history) || history.length === 0) return true;
  return !history.some((turn) => turn?.role === 'assistant');
}

export function resolveFdeActorKind(input: {
  question?: string | null;
  orgCategory?: string | null;
  callerScope?: string | null;
}): FdeActorKind {
  const q = (input.question ?? '').toLowerCase();
  if (q.includes('foundation program officer')) return 'foundation';
  if (q.includes('corporate csr')) return 'corporate';
  if (q.includes('board member fiduciary')) return 'board';
  if (q.includes('individual donor')) return 'donor';
  if (q.includes('household program participant')) return 'beneficiary';

  const cat = (input.orgCategory ?? '').toLowerCase();
  if (cat.includes('foundation') || cat.includes('grantmaker') || cat.includes('endowment')) {
    return 'foundation';
  }
  if (cat.includes('corporate') || cat.includes('csr') || cat.includes('company')) {
    return 'corporate';
  }
  if (input.callerScope === 'donor_portal') return 'donor';
  return 'nonprofit';
}

const ACTOR_WORKSPACE_EXAMPLES: Readonly<Record<FdeActorKind, string>> = {
  nonprofit:
    'a domestic violence clinic gets confidential intake/safety & survivor case tracking + VOCA/Cal OES grant tracking; a housing benefits provider gets housing navigation/placements & landlord/unit readiness + HUD/city grant tracking; a food bank gets households served & pantry inventory + volunteer shifts',
  foundation:
    'a foundation or grantmaker gets Grantee Portfolio & Outcomes, RFP & Tranche Release Queue, and AB 488 / IRS Pub 78 Compliance Vetting',
  corporate:
    'a corporation or CSR team gets 1:1 Employee Match Pool, Team Volunteer Shift Holds, and ESG Impact Proof & Charity Vetting',
  board:
    'a board member gets Fiduciary Cash & Runway Oversight, Form 990 Functional Ratios, and Governance & Compliance Calendar',
  donor:
    'an individual donor or volunteer gets My Giving & 501(c)(3) Tax Receipts, Employer Match Tracker, and Local Volunteer Shifts',
  beneficiary:
    'an individual or household participant gets My Benefits & Support Pass, Local Services & Pantry Slots, and Family Workshops',
};

const ACTOR_LABEL: Readonly<Record<FdeActorKind, string>> = {
  nonprofit: 'nonprofit organization',
  foundation: 'foundation / grantmaker',
  corporate: 'corporate giving / CSR team',
  board: 'board fiduciary',
  donor: 'individual donor / volunteer',
  beneficiary: 'community member / participant',
};

/**
 * Loads the org or principal's existing custom workspaces (`workspace_pages` and
 * `stakeholder_custom_workspaces`). Returns `null` on DB error or mock clients
 * without those tables so callers fail safe without triggering Turn-1 setup.
 */
export async function loadCustomWorkspaceSummaries(
  client: SupabaseClient,
  nonprofitId: string,
  principalScopeId?: string | null,
): Promise<CustomWorkspaceSummaryItem[] | null> {
  const orgId = nonprofitId.trim();
  const scopeId = principalScopeId?.trim() || orgId;
  if (!orgId && !scopeId) return null;
  try {
    const [pagesRes, stakeholderRes] = await Promise.all([
      orgId
        ? client
            .from('workspace_pages')
            .select('id, title')
            .eq('nonprofit_id', orgId)
            .eq('workspace_tab', 'programs')
            .is('archived_at', null)
            .is('deleted_at', null)
            .order('position', { ascending: true })
            .limit(25)
        : Promise.resolve({ data: [] as unknown[], error: null }),
      scopeId
        ? client
            .from('stakeholder_custom_workspaces')
            .select('id, label')
            .eq('workspace_scope_id', scopeId)
            .is('deleted_at', null)
            .order('sort_order', { ascending: true })
            .limit(25)
        : Promise.resolve({ data: [] as unknown[], error: null }),
    ]);
    if (orgId && (pagesRes.error || !Array.isArray(pagesRes.data))) return null;
    const items: CustomWorkspaceSummaryItem[] = [];
    if (Array.isArray(pagesRes.data)) {
      for (const row of pagesRes.data) {
        items.push({
          id: String((row as { id: unknown }).id),
          title: String((row as { title: unknown }).title ?? ''),
          source: 'workspace_pages',
        });
      }
    }
    if (!stakeholderRes.error && Array.isArray(stakeholderRes.data)) {
      for (const row of stakeholderRes.data) {
        items.push({
          id: String((row as { id: unknown }).id),
          title: String((row as { label: unknown }).label ?? ''),
          source: 'stakeholder_custom_workspaces',
        });
      }
    }
    return items;
  } catch {
    return null;
  }
}

export async function hasExistingCustomWorkspaces(
  client: SupabaseClient,
  nonprofitId: string,
  principalScopeId?: string | null,
): Promise<boolean> {
  const items = await loadCustomWorkspaceSummaries(client, nonprofitId, principalScopeId);
  if (items === null) return true;
  return items.length > 0;
}

export interface FdeFirstTurnContext {
  nonprofitId: string;
  actorKind?: FdeActorKind;
  orgName?: string | null;
  city?: string | null;
  state?: string | null;
  category?: string | null;
  mission?: string | null;
  description?: string | null;
}

const clean = (v?: string | null, max = 160): string =>
  typeof v === 'string'
    ? v
        .replace(/[\u2014\u2013]/g, '-')
        .trim()
        .slice(0, max)
    : '';

export function buildFdeFirstTurnDirective(ctx: FdeFirstTurnContext): string {
  const actorKind = ctx.actorKind ?? 'nonprofit';
  const name = clean(ctx.orgName, 120) || `this ${ACTOR_LABEL[actorKind]}`;
  const city = clean(ctx.city, 80);
  const state = clean(ctx.state, 40);
  const location = [city, state].filter(Boolean).join(', ');
  const category = clean(ctx.category, 80);
  const summary = clean(ctx.mission, 240) || clean(ctx.description, 240);
  const npCite = `[nonprofit:${ctx.nonprofitId.trim()}]`;

  const identityLine = [
    `Actor Type: ${ACTOR_LABEL[actorKind]}`,
    `Name: ${name}`,
    location ? `Location: ${location}` : '',
    category ? `Focus/Category: ${category}` : '',
    summary ? `Mission/Summary: ${summary}` : '',
    `Citation: ${npCite}`,
  ]
    .filter(Boolean)
    .join(' | ');

  return [
    'Forward Deployed Engineer First-Turn Workspace Setup (ACTIVE):',
    `- ${identityLine}`,
    "- This is the user's very first message in a brand-new Mind Light workspace with no custom workspaces yet.",
    `- Open warmly by showing immediate understanding of who they are, what public benefit they deliver or support, and where they operate, citing ${npCite} (for example: "I see you're a ${category || ACTOR_LABEL[actorKind]} in ${location || 'your community'}...").`,
    '- Immediately call `setup_tailored_workspaces` in this turn to create 2 or 3 tailored workspaces on their left rail (each with a short clear title, matching iconId/colorId, and 2-4 relevant starter cardKeys from the allowed list).',
    `- Tailor the workspaces to their exact role and public-benefit work: e.g., ${ACTOR_WORKSPACE_EXAMPLES[actorKind]}.`,
    '- After `setup_tailored_workspaces` succeeds, tell the user which workspaces you just created and started setting up for them, and let them know what they can do next on the site (open any workspace on their rail, connect tools, import a sheet, or ask you to track grants, donors, or programs).',
    '- Keep your reply warm, concrete, and concise. Never invent numbers, balances, or client records, and never use em dashes.',
  ].join('\n');
}

export interface FdeOngoingContext {
  actorKind: FdeActorKind;
  orgName?: string | null;
  existingWorkspaces: readonly CustomWorkspaceSummaryItem[];
}

export function buildFdeOngoingDirective(ctx: FdeOngoingContext): string {
  const name = clean(ctx.orgName, 120) || `this ${ACTOR_LABEL[ctx.actorKind]}`;
  const wsList =
    ctx.existingWorkspaces.length > 0
      ? ctx.existingWorkspaces
          .map((w) => w.title)
          .filter(Boolean)
          .slice(0, 10)
          .join(', ')
      : '(none yet)';

  return [
    'Forward Deployed Engineer Platform Awareness (Ongoing):',
    `- Actor: ${ACTOR_LABEL[ctx.actorKind]} (${name}) | Custom workspaces on rail: ${wsList}.`,
    '- As you continue helping on every turn, connect their real-world request to what they can do on the site: open or navigate to built-in windows (`navigate_user`, `open_record`), connect external software (`connect_integration`), set up standing monitors (`stage_monitor_commit`), stage governed records (`program-create`, `grant-save-to-workspace`, `emit_workspace_card`), or evolve their rail (`setup_tailored_workspaces` can create a new workspace or add new cards to an existing workspace whenever a new need emerges).',
    '- Never invent numbers or records, never use em dashes, and only suggest site actions that actually exist.',
  ].join('\n');
}

export function buildFdeTurnDirective(input: {
  enabled: boolean;
  firstTurn: boolean;
  existingWorkspaces: readonly CustomWorkspaceSummaryItem[] | null;
  nonprofitId: string;
  question?: string | null;
  organization?: {
    name?: string | null;
    city?: string | null;
    state?: string | null;
    category?: string | null;
    mission?: string | null;
    description?: string | null;
  } | null;
}): string {
  if (!input.enabled || input.existingWorkspaces === null) return '';
  const org = input.organization;
  const actorKind = resolveFdeActorKind({
    question: input.question,
    orgCategory: org?.category ?? null,
  });
  if (input.firstTurn && input.existingWorkspaces.length === 0) {
    return buildFdeFirstTurnDirective({
      nonprofitId: input.nonprofitId,
      actorKind,
      orgName: org?.name ?? null,
      city: org?.city ?? null,
      state: org?.state ?? null,
      category: org?.category ?? null,
      mission: org?.mission ?? null,
      description: org?.description ?? null,
    });
  }
  return buildFdeOngoingDirective({
    actorKind,
    orgName: org?.name ?? null,
    existingWorkspaces: input.existingWorkspaces,
  });
}
