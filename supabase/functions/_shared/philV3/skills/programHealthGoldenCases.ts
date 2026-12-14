/**
 * Phil program_health golden eval fixtures (Edge / Deno runtime).
 *
 * Three pure data fixtures the Deno suite consumes:
 *   - `thinTemplateClone`: a program fresh off a template (spec + targets, no
 *     budget / served / campaign) -> a REAL pulse in gap-map mode, never blank.
 *   - `operatingProgram`: targets with logged currents + fresh surface records
 *     -> a pulse with progress bars and a program citation.
 *   - `emptyOrg`: zero programs -> the one honest recoverable abstain.
 *
 * Each fixture carries the inbound `message`, the rows the fake port returns,
 * and what the pulse is expected to hold. Pure data; no I/O, no provider, no
 * DB, no `any`. No em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';
import type { ProgramHealthRow, ProgramSurfaceRecordStat } from './programHealth.port.ts';

/** One pure program_health golden fixture. */
export interface ProgramHealthGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  rows: ProgramHealthRow[];
  stats: ProgramSurfaceRecordStat[];
  /** Whether a real pulse (not an abstain) is expected. */
  expectsPulse: boolean;
  /** Expected spine percent for the targeted program (null for abstain cases). */
  expectedSpinePercent: number | null;
}

const SESSION: SkillSession = { id: 'program-session-1', nonprofitId: 'np-golden', channel: 'web' };

function message(text: string): SkillMessage {
  return {
    userId: 'user-golden',
    nonprofitId: 'np-golden',
    channel: 'web',
    sessionToken: 'tok-golden',
    text,
    receivedAt: new Date().toISOString(),
  };
}

/** A recent ISO timestamp guaranteed inside the 14-day freshness window. */
function recentIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString();
}

function programRow(args: {
  id: string;
  name: string;
  budget?: number | null;
  served?: number | null;
  campaignId?: string | null;
  kpis?: unknown;
  workspaceConfig?: unknown;
}): ProgramHealthRow {
  return {
    id: args.id,
    name: args.name,
    status: 'active',
    record: {
      id: args.id,
      nonprofit_id: 'np-golden',
      name: args.name,
      description: 'Weekly grocery distribution.',
      budget: args.budget ?? null,
      beneficiaries_served: args.served ?? null,
      campaign_id: args.campaignId ?? null,
      kpis: args.kpis ?? null,
      workspace_config: args.workspaceConfig ?? null,
    },
  };
}

// ─── Fixture 1: thin template clone (gap-map mode) ───────────────────────────
// Name + population + problem + targets are real (what Wave 0 made templates
// carry); budget, served count, and campaign are open. 4 of 7 checks -> 57%.

export const thinTemplateClone: ProgramHealthGoldenCase = {
  name: 'thinTemplateClone',
  message: message('give me a program pulse'),
  session: SESSION,
  rows: [
    programRow({
      id: 'prog-thin',
      name: 'Community Food Pantry',
      kpis: {
        targets: [
          { metric: 'Households served per week', target: '150' },
          { metric: 'Pounds of food distributed', target: '4000' },
        ],
      },
      workspaceConfig: {
        program_spec_v1: {
          problem_statement: 'Households run short of groceries before month end.',
          population_served: 'Low-income households in the surrounding neighborhoods.',
          delivery_phases: ['Intake', 'Sourcing', 'Distribution day', 'Follow-up'],
        },
      },
    }),
  ],
  stats: [],
  expectsPulse: true,
  expectedSpinePercent: 57,
};

// ─── Fixture 2: operating program (targets vs currents + fresh records) ──────

export const operatingProgram: ProgramHealthGoldenCase = {
  name: 'operatingProgram',
  message: message('how is our community food pantry program doing'),
  session: SESSION,
  rows: [
    programRow({
      id: 'prog-op',
      name: 'Community Food Pantry',
      budget: 24000,
      served: 128,
      campaignId: 'camp-1',
      kpis: {
        targets: [
          { metric: 'Households served per week', target: '150', current: '128' },
          { metric: 'Pounds of food distributed', target: '4000', current: '3420' },
        ],
      },
      workspaceConfig: {
        program_spec_v1: {
          problem_statement: 'Households run short of groceries before month end.',
          population_served: 'Low-income households in the surrounding neighborhoods.',
        },
      },
    }),
  ],
  stats: [
    { programId: 'prog-op', moduleId: 'mod-stock', updatedAt: recentIso(2) },
    { programId: 'prog-op', moduleId: 'mod-shifts', updatedAt: recentIso(5) },
    { programId: 'prog-op', moduleId: 'mod-sites', updatedAt: recentIso(40) },
  ],
  expectsPulse: true,
  expectedSpinePercent: 100,
};

// ─── Fixture 3: empty org (the one honest abstain) ───────────────────────────

export const emptyOrg: ProgramHealthGoldenCase = {
  name: 'emptyOrg',
  message: message('how are our programs doing'),
  session: SESSION,
  rows: [],
  stats: [],
  expectsPulse: false,
  expectedSpinePercent: null,
};

export const PROGRAM_HEALTH_GOLDEN_CASES: ProgramHealthGoldenCase[] = [
  thinTemplateClone,
  operatingProgram,
  emptyOrg,
];
