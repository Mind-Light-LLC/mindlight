/**
 * Pure mapping from the org's grounding reads to the three Answer Studio
 * grounding pillars and their insertable facts (no I/O, no React, no `any`).
 *
 * The three pillars are a UI grouping over data the org already owns:
 *   - Mission and Strategy:      mission statement / problem / population /
 *                                theory of change / vision, plus program pillars.
 *   - People and Capacity:       the active roster (names and roles).
 *   - Financials and Track Record: the org's programs (delivery track record).
 *
 * A "fact" is a short, org-authored snippet a writer can insert into an answer.
 * Nothing here fabricates: a pillar with no source data yields an empty fact
 * list and the panel shows an honest empty state. No em dashes.
 */
import { humanizeRole } from '../../portfolio/rosterDisplay';

/** The stable key for one grounding pillar. */
export type PillarKey = 'mission' | 'people' | 'financials';

/** One insertable grounding fact. */
export interface GroundingFact {
  /** Stable id (pillar key plus an index) for list keys and insert tracking. */
  id: string;
  /** A short label for where the fact came from (e.g. "Mission", "Program"). */
  label: string;
  /** The org-authored snippet to insert. */
  text: string;
}

/** One grounding pillar with its facts. */
export interface GroundingPillar {
  key: PillarKey;
  title: string;
  /** A one-line description of what this pillar grounds. */
  blurb: string;
  facts: GroundingFact[];
}

/** Loose mission shape (only the fields we read). */
export interface MissionLike {
  mission_statement?: string | null;
  problem_statement?: string | null;
  primary_population?: string | null;
  theory_of_change?: string | null;
  vision_statement?: string | null;
}

/** Loose pillar shape (only the fields we read). */
export interface PillarLike {
  name?: string | null;
  description?: string | null;
}

/** Loose program shape (only the fields we read). */
export interface ProgramLike {
  name?: string | null;
  description?: string | null;
  summary?: string | null;
}

/** Loose roster member shape (only the fields we read). */
export interface RosterMemberLike {
  full_name?: string | null;
  role?: string | null;
  profiles?: { display_name?: string | null; full_name?: string | null } | null;
}

/** Trim a value to a non-empty string, or null. */
function clean(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Build the Mission and Strategy pillar facts from mission + pillars. */
function missionFacts(mission: MissionLike | null, pillars: PillarLike[]): GroundingFact[] {
  const facts: GroundingFact[] = [];
  const push = (label: string, text: string | null) => {
    if (text) facts.push({ id: `mission-${facts.length}`, label, text });
  };
  if (mission) {
    push('Mission', clean(mission.mission_statement));
    push('Problem', clean(mission.problem_statement));
    push('Population', clean(mission.primary_population));
    push('Theory of change', clean(mission.theory_of_change));
    push('Vision', clean(mission.vision_statement));
  }
  for (const pillar of pillars) {
    const name = clean(pillar.name);
    const desc = clean(pillar.description);
    if (name && desc) push('Pillar', `${name}: ${desc}`);
    else if (name) push('Pillar', name);
  }
  return facts;
}

/** Resolve a roster member display name. */
function memberName(member: RosterMemberLike): string | null {
  return (
    clean(member.profiles?.display_name) ||
    clean(member.profiles?.full_name) ||
    clean(member.full_name)
  );
}

/** Build the People and Capacity pillar facts from the roster. */
function peopleFacts(roster: RosterMemberLike[]): GroundingFact[] {
  const facts: GroundingFact[] = [];
  for (const member of roster) {
    const name = memberName(member);
    if (!name) continue;
    const rawRole = clean(member.role);
    const role = rawRole ? humanizeRole(rawRole) : null;
    facts.push({
      id: `people-${facts.length}`,
      label: 'Team',
      text: role ? `${name}, ${role}` : name,
    });
  }
  return facts;
}

/** Build the Financials and Track Record pillar facts from programs. */
function financialsFacts(programs: ProgramLike[]): GroundingFact[] {
  const facts: GroundingFact[] = [];
  for (const program of programs) {
    const name = clean(program.name);
    if (!name) continue;
    const desc = clean(program.description) || clean(program.summary);
    facts.push({
      id: `financials-${facts.length}`,
      label: 'Program',
      text: desc ? `${name}: ${desc}` : name,
    });
  }
  return facts;
}

/** Inputs to the pillar builder (all optional / tolerated). */
export interface GroundingInputs {
  mission: MissionLike | null;
  pillars: PillarLike[];
  roster: RosterMemberLike[];
  programs: ProgramLike[];
}

/**
 * Build the three grounding pillars (always all three, in order) with their
 * facts. Empty source data yields a pillar with an empty fact list; the panel
 * renders an honest empty state for those. Pure; never throws.
 */
export function buildGroundingPillars(inputs: GroundingInputs): GroundingPillar[] {
  return [
    {
      key: 'mission',
      title: 'Mission and Strategy',
      blurb: 'Your mission, the problem you address, who you serve, and your program pillars.',
      facts: missionFacts(inputs.mission, inputs.pillars ?? []),
    },
    {
      key: 'people',
      title: 'People and Capacity',
      blurb: 'The team who will carry out the work.',
      facts: peopleFacts(inputs.roster ?? []),
    },
    {
      key: 'financials',
      title: 'Financials and Track Record',
      blurb: 'The programs you run today, as evidence of delivery.',
      facts: financialsFacts(inputs.programs ?? []),
    },
  ];
}
