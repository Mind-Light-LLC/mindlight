/**
 * Tailored workspace setup tool (`setup_tailored_workspaces`, Edge / Deno runtime).
 *
 * Allows Phil on a nonprofit's first turn (or when asked to set up workspaces)
 * to create 1 to 4 custom `workspace_pages` on the `programs` rail and place
 * relevant starter cards in `workspace_workflow_placements`.
 *
 * Closed-list validated against `GENESIS_ICON_IDS`, `GENESIS_COLOR_IDS`, and
 * `PROGRAMS_STARTER_CARD_KEYS`. Idempotent by normalized title so retries never
 * create duplicate pages. No `any`, no em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  GENESIS_COLOR_IDS,
  GENESIS_ICON_IDS,
  type GenesisColorId,
  type GenesisIconId,
} from '../../workspaceGenesis/contract.ts';
import type { PerceiveSnapshot } from '../skills/assist.io.ts';
import type { AgentReadTool, ReadToolContext, ReadToolResult } from './types.ts';

export const SETUP_TAILORED_WORKSPACES_TOOL_NAME = 'setup_tailored_workspaces' as const;

export const PROGRAMS_STARTER_CARD_KEYS = [
  'enrolled',
  'directory',
  'funding',
  'finances.budgets',
  'waitlist',
  'openings',
  'intake',
  'reports',
  'templates',
  'people',
  'stories',
  'portfolio',
  'grants.matches',
  'finances.runway',
  'grants.deadlines',
  'donors.today',
  'attendance',
  'campaigns',
  'households-searching',
  'placements-vs-contract',
  'unit-inspections',
  'landlords-to-call',
  'grants-paying-for-placements',
  'households-this-week',
  'running-low',
  'saturday-volunteer-shifts',
  'pounds-vs-food-bank-target',
  'mobile-pantry-stops',
  'raise-goal',
  'seats-sold',
  'sponsor-pledges',
  'ticket-check-in',
  'run-of-show',
  'auction-items',
  'waiting',
  'reading-growth',
  'tutor-hours',
  'sessions',
  'consent',
  'applications-by-stage',
  'verifications-expiring',
  'assistance-paid-vs-allocation',
  'payment-proof',
  'weatherization-referrals',
] as const;

const ICON_SET = new Set<string>(GENESIS_ICON_IDS);
const COLOR_SET = new Set<string>(GENESIS_COLOR_IDS);
const CARD_KEY_SET = new Set<string>(PROGRAMS_STARTER_CARD_KEYS);

const MAX_WORKSPACES_PER_CALL = 4;
const MAX_CARDS_PER_WORKSPACE = 6;
const DEFAULT_CARD_KEYS: readonly string[] = ['intake', 'enrolled', 'grants.matches'];

export interface TailoredWorkspaceSpec {
  title: string;
  iconId: GenesisIconId;
  colorId: GenesisColorId;
  cardKeys: string[];
  reason: string;
}

export interface CreatedWorkspaceSummary {
  id: string;
  title: string;
  iconId: GenesisIconId;
  colorId: GenesisColorId;
  cardKeys: string[];
  addedCardKeys: string[];
  reason: string;
  alreadyExists: boolean;
}

export interface SetupWorkspacesDbPort {
  listExistingPages(
    nonprofitId: string,
  ): Promise<Array<{ id: string; title: string; position: number }>>;
  listPageCardKeys?(nonprofitId: string, pageId: string): Promise<string[]>;
  insertPage(input: {
    nonprofitId: string;
    title: string;
    position: number;
    iconId: GenesisIconId;
    colorId: GenesisColorId;
    userId: string | null;
  }): Promise<{ id: string; title: string } | null>;
  insertPlacements(input: {
    nonprofitId: string;
    pageId: string;
    cardKeys: readonly string[];
    startPosition?: number;
    userId: string | null;
  }): Promise<boolean>;
}

const cleanTitle = (raw: unknown): string =>
  typeof raw === 'string'
    ? raw
        .replace(/[\u2014\u2013]/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80)
    : '';

const cleanReason = (raw: unknown): string =>
  typeof raw === 'string'
    ? raw
        .replace(/[\u2014\u2013]/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 240)
    : '';

export function normalizeWorkspaceSpecs(raw: unknown): TailoredWorkspaceSpec[] {
  if (!Array.isArray(raw)) return [];
  const seenTitles = new Set<string>();
  const specs: TailoredWorkspaceSpec[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const title = cleanTitle(rec.title);
    if (!title) continue;
    const norm = title.toLowerCase();
    if (seenTitles.has(norm)) continue;
    seenTitles.add(norm);

    const rawIcon = typeof rec.iconId === 'string' ? rec.iconId.trim() : '';
    const iconId: GenesisIconId = ICON_SET.has(rawIcon) ? (rawIcon as GenesisIconId) : 'general';

    const rawColor = typeof rec.colorId === 'string' ? rec.colorId.trim() : '';
    const colorId: GenesisColorId = COLOR_SET.has(rawColor)
      ? (rawColor as GenesisColorId)
      : 'programs';

    const rawCards = Array.isArray(rec.cardKeys) ? rec.cardKeys : [];
    const cardKeys: string[] = [];
    const seenCards = new Set<string>();
    for (const key of rawCards) {
      if (typeof key !== 'string') continue;
      const trimmed = key.trim();
      if (!CARD_KEY_SET.has(trimmed) || seenCards.has(trimmed)) continue;
      seenCards.add(trimmed);
      cardKeys.push(trimmed);
      if (cardKeys.length >= MAX_CARDS_PER_WORKSPACE) break;
    }
    if (cardKeys.length === 0) {
      cardKeys.push(...DEFAULT_CARD_KEYS);
    }

    specs.push({
      title,
      iconId,
      colorId,
      cardKeys,
      reason: cleanReason(rec.reason) || `Starter workspace for ${title}.`,
    });
    if (specs.length >= MAX_WORKSPACES_PER_CALL) break;
  }

  return specs;
}

function isMissingStyleColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === '42703' || error.code === 'PGRST204') return true;
  const msg = String(error.message ?? '').toLowerCase();
  return msg.includes('icon_id') || msg.includes('color_id') || msg.includes('rail_group');
}

export function createSupabaseSetupWorkspacesPort(client: SupabaseClient): SetupWorkspacesDbPort {
  return {
    async listExistingPages(nonprofitId: string) {
      const { data, error } = await client
        .from('workspace_pages')
        .select('id, title, position')
        .eq('nonprofit_id', nonprofitId)
        .eq('workspace_tab', 'programs')
        .is('archived_at', null)
        .is('deleted_at', null)
        .order('position', { ascending: true })
        .limit(100);
      if (error || !Array.isArray(data)) return [];
      return data.map((row) => ({
        id: String((row as { id: unknown }).id),
        title: String((row as { title: unknown }).title ?? ''),
        position: Number((row as { position: unknown }).position ?? 0),
      }));
    },

    async listPageCardKeys(nonprofitId: string, pageId: string) {
      const { data, error } = await client
        .from('workspace_workflow_placements')
        .select('workflow_key')
        .eq('nonprofit_id', nonprofitId)
        .eq('workspace_tab', 'programs')
        .eq('page_id', pageId)
        .is('deleted_at', null)
        .limit(100);
      if (error || !Array.isArray(data)) return [];
      return data
        .map((r) => String((r as { workflow_key?: unknown }).workflow_key ?? '').trim())
        .filter(Boolean);
    },

    async insertPage(input) {
      const basePayload = {
        nonprofit_id: input.nonprofitId,
        workspace_tab: 'programs',
        title: input.title,
        position: input.position,
        created_by: input.userId,
      };
      const styledPayload = {
        ...basePayload,
        icon_id: input.iconId,
        color_id: input.colorId,
        rail_group: 'primary',
      };
      let res = await client
        .from('workspace_pages')
        .insert(styledPayload)
        .select('id, title')
        .single();
      if (isMissingStyleColumnError(res.error)) {
        res = await client.from('workspace_pages').insert(basePayload).select('id, title').single();
      }
      if (res.error || !res.data) return null;
      return {
        id: String((res.data as { id: unknown }).id),
        title: String((res.data as { title: unknown }).title ?? input.title),
      };
    },

    async insertPlacements(input) {
      if (input.cardKeys.length === 0) return true;
      const basePos = input.startPosition ?? 0;
      const rows = input.cardKeys.map((key, idx) => ({
        nonprofit_id: input.nonprofitId,
        workspace_tab: 'programs',
        page_id: input.pageId,
        workflow_key: key,
        position: basePos + idx,
        col_span: 1,
        row_span: 1,
        created_by: input.userId,
      }));
      const { error } = await client.from('workspace_workflow_placements').insert(rows);
      return !error;
    },
  };
}

export interface CreateSetupWorkspacesToolOptions {
  client?: SupabaseClient;
  dbPort?: SetupWorkspacesDbPort;
  baseline?: PerceiveSnapshot;
}

export function createSetupWorkspacesTool(
  opts: CreateSetupWorkspacesToolOptions = {},
): AgentReadTool {
  const port = opts.dbPort ?? (opts.client ? createSupabaseSetupWorkspacesPort(opts.client) : null);

  return {
    capabilityName: SETUP_TAILORED_WORKSPACES_TOOL_NAME,
    tool: {
      name: SETUP_TAILORED_WORKSPACES_TOOL_NAME,
      description:
        'Create 1 to 4 tailored custom workspaces on the rail (for any nonprofit, foundation, corporation, board, donor, or participant) with relevant starter cards from the catalog. Idempotent by title.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['workspaces'],
        properties: {
          workspaces: {
            type: 'array',
            minItems: 1,
            maxItems: MAX_WORKSPACES_PER_CALL,
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['title', 'iconId', 'colorId', 'cardKeys', 'reason'],
              properties: {
                title: { type: 'string', description: 'Short workspace name, 1 to 80 chars.' },
                iconId: { type: 'string', enum: [...GENESIS_ICON_IDS] },
                colorId: { type: 'string', enum: [...GENESIS_COLOR_IDS] },
                cardKeys: {
                  type: 'array',
                  minItems: 1,
                  maxItems: MAX_CARDS_PER_WORKSPACE,
                  items: { type: 'string', enum: [...PROGRAMS_STARTER_CARD_KEYS] },
                },
                reason: {
                  type: 'string',
                  description: 'One sentence explaining why this fits the org.',
                },
              },
            },
          },
        },
      },
    },
    async run(args: Record<string, unknown>, ctx: ReadToolContext): Promise<ReadToolResult> {
      const nonprofitId =
        ctx.capabilityContext.nonprofitId?.trim() ||
        opts.baseline?.snapshot?.organization?.id?.trim() ||
        '';
      if (!nonprofitId) {
        return {
          ok: false,
          payload: { error: 'A nonprofit workspace id is required.' },
          retrieved: [],
        };
      }
      if (!port) {
        return {
          ok: false,
          payload: { error: 'Workspace setup store is unavailable.' },
          retrieved: [],
        };
      }
      const specs = normalizeWorkspaceSpecs(args.workspaces);
      if (specs.length === 0) {
        return {
          ok: false,
          payload: { error: 'Provide at least one valid workspace specification.' },
          retrieved: [],
        };
      }

      const userId = ctx.capabilityContext.userId?.trim() || null;
      const existing = await port.listExistingPages(nonprofitId);
      const existingByTitle = new Map(existing.map((p) => [p.title.trim().toLowerCase(), p]));
      let nextPos = existing.reduce((max, p) => Math.max(max, p.position), -1) + 1;

      const results: CreatedWorkspaceSummary[] = [];
      let createdCount = 0;
      let existingCount = 0;

      for (const spec of specs) {
        const match = existingByTitle.get(spec.title.toLowerCase());
        if (match) {
          existingCount += 1;
          const existingKeys = port.listPageCardKeys
            ? await port.listPageCardKeys(nonprofitId, match.id)
            : [];
          const existingKeySet = new Set(existingKeys);
          const missingKeys = spec.cardKeys.filter((k) => !existingKeySet.has(k));
          if (missingKeys.length > 0 && port.listPageCardKeys) {
            await port.insertPlacements({
              nonprofitId,
              pageId: match.id,
              cardKeys: missingKeys,
              startPosition: existingKeys.length,
              userId,
            });
          }
          results.push({
            id: match.id,
            title: match.title,
            iconId: spec.iconId,
            colorId: spec.colorId,
            cardKeys: spec.cardKeys,
            addedCardKeys: missingKeys,
            reason: spec.reason,
            alreadyExists: true,
          });
          continue;
        }
        const inserted = await port.insertPage({
          nonprofitId,
          title: spec.title,
          position: Math.min(nextPos, 999),
          iconId: spec.iconId,
          colorId: spec.colorId,
          userId,
        });
        if (!inserted) continue;
        nextPos += 1;
        createdCount += 1;
        await port.insertPlacements({
          nonprofitId,
          pageId: inserted.id,
          cardKeys: spec.cardKeys,
          userId,
        });
        results.push({
          id: inserted.id,
          title: inserted.title,
          iconId: spec.iconId,
          colorId: spec.colorId,
          cardKeys: spec.cardKeys,
          addedCardKeys: spec.cardKeys,
          reason: spec.reason,
          alreadyExists: false,
        });
      }

      const orgName = opts.baseline?.snapshot?.organization?.name?.trim() || 'your organization';
      const summaryLines = results.map(
        (w) => `${w.title} (${w.cardKeys.length} starter cards: ${w.cardKeys.join(', ')})`,
      );

      return {
        ok: true,
        payload: {
          nonprofitId,
          createdCount,
          existingCount,
          workspaces: results,
        },
        retrieved: [
          {
            label: `Tailored workspaces for ${orgName}`,
            snippet:
              summaryLines.length > 0
                ? `Configured workspaces for ${orgName}: ${summaryLines.join('; ')}.`
                : `No new workspaces created for ${orgName}.`,
            citation: { kind: 'nonprofit', nonprofitId },
          },
        ],
      };
    },
  };
}
