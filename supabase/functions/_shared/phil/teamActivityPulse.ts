/**
 * Compact Team Activity Pulse & Work Collision Detector for Phil (pure, no I/O).
 * Filters all inputs via domainAccessFilter so unchecked or confidential_case
 * domains never leak into prompt context.
 */

import {
  filterOrgContextByCheckmarks,
  type DomainCheckmarks,
  type PhilAccessDomain,
  type ScopedOrgConnector,
  type ScopedWorkItem,
} from './domainAccessFilter.ts';

export const TEAM_PULSE_MAX_TOKENS = 120;
const MAX_CONNECTORS = 6;
const MAX_ACTIVITIES = 4;

export interface TeamActivityPulseInput {
  readonly currentUserId: string;
  readonly checkmarks: Partial<DomainCheckmarks> | DomainCheckmarks;
  readonly activeWorkItems: readonly ScopedWorkItem[];
  readonly sharedConnectors: readonly ScopedOrgConnector[];
  readonly nowIso: string;
}

export interface TeamActivityPulseResult {
  readonly promptText: string;
  readonly estimatedTokens: number;
  readonly sharedConnectorLabels: readonly string[];
  readonly teammateActivities: readonly string[];
  readonly blockedCount: number;
  readonly scopeViolationCount: number;
}

export interface WorkCollisionCollaborator {
  readonly userId: string;
  readonly name: string;
  readonly title: string;
  readonly domain: PhilAccessDomain;
  readonly status: string;
  readonly updatedAt: string;
}

export interface WorkCollisionResult {
  readonly hasCollision: boolean;
  readonly collaborators: readonly WorkCollisionCollaborator[];
  readonly warningText: string | null;
}

export function estimatePromptTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(Math.ceil(trimmed.split(/\s+/).length * 1.35), Math.ceil(trimmed.length / 4));
}

function formatAge(updatedAtIso: string, nowMs: number): string {
  const updatedMs = Date.parse(updatedAtIso);
  if (!Number.isFinite(updatedMs) || !Number.isFinite(nowMs)) return 'recently';
  const mins = Math.max(0, Math.round((nowMs - updatedMs) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  return hrs < 24 ? `${hrs}h ago` : `${Math.round(hrs / 24)}d ago`;
}

function clampToBudget(lines: readonly string[]): string {
  const kept: string[] = [];
  for (const line of lines) {
    if (estimatePromptTokens([...kept, line].join('\n')) <= TEAM_PULSE_MAX_TOKENS) kept.push(line);
    else if (kept.length === 0)
      return `${line.slice(0, TEAM_PULSE_MAX_TOKENS * 4 - 3).trimEnd()}...`;
    else break;
  }
  return kept.join('\n');
}

function formatSection(label: string, items: readonly string[], cap: number, sep: string): string {
  const shown = items.slice(0, cap);
  const extra = items.length - shown.length;
  const more = extra > 0 ? (sep === ', ' ? ` (+${extra} more)` : `; +${extra} more`) : '';
  return `${label}: ${shown.join(sep)}${more}.`;
}

/** Build a <= 120-token pulse of shared org connectors and teammate drafts. */
export function buildTeamActivityPulse(input: TeamActivityPulseInput): TeamActivityPulseResult {
  const filtered = filterOrgContextByCheckmarks({
    checkmarks: input.checkmarks,
    memories: [],
    connectors: input.sharedConnectors,
    workItems: input.activeWorkItems,
  });
  const nowMs = Date.parse(input.nowIso);
  const currentId = input.currentUserId.trim();
  const connectors = filtered.allowedConnectors.map((c) =>
    c.sharedByName?.trim() ? `${c.label.trim()} (via ${c.sharedByName.trim()})` : c.label.trim(),
  );
  const activities = [...filtered.allowedWorkItems]
    .filter((i) => i.actorUserId.trim() !== currentId)
    .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))
    .map((i) => {
      const verb = i.status === 'drafting' || i.status === 'started' ? 'started' : 'updated';
      return `${i.actorName.trim()} ${verb} ${i.title.trim()} ${formatAge(i.updatedAt, nowMs)}`;
    });

  const lines = [
    connectors.length
      ? formatSection('Shared org connectors', connectors, MAX_CONNECTORS, ', ')
      : '',
    activities.length ? formatSection('Team activity', activities, MAX_ACTIVITIES, '; ') : '',
  ].filter(Boolean);
  const promptText = lines.length ? clampToBudget(lines) : '';
  return {
    promptText,
    estimatedTokens: estimatePromptTokens(promptText),
    sharedConnectorLabels: connectors,
    teammateActivities: activities,
    blockedCount: filtered.blockedCounts.total,
    scopeViolationCount: filtered.scopeViolationCount,
  };
}

/** Detect if a teammate is already working on entityId in an allowed domain. */
export function detectWorkCollision(
  entityId: string,
  currentUserId: string,
  activeWorkItems: readonly ScopedWorkItem[],
  checkmarks: Partial<DomainCheckmarks> | DomainCheckmarks,
): WorkCollisionResult {
  const target = entityId.trim();
  const currentId = currentUserId.trim();
  if (!target) return { hasCollision: false, collaborators: [], warningText: null };

  const filtered = filterOrgContextByCheckmarks({
    checkmarks,
    memories: [],
    connectors: [],
    workItems: activeWorkItems,
  });
  const collaborators: WorkCollisionCollaborator[] = filtered.allowedWorkItems
    .filter((i) => i.entityId?.trim() === target && i.actorUserId.trim() !== currentId)
    .map((i) => ({
      userId: i.actorUserId,
      name: i.actorName,
      title: i.title,
      domain: i.domain,
      status: i.status,
      updatedAt: i.updatedAt,
    }));
  if (collaborators.length === 0) {
    return { hasCollision: false, collaborators: [], warningText: null };
  }
  const names = [...new Set(collaborators.map((c) => c.name.trim()))].join(', ');
  return {
    hasCollision: true,
    collaborators,
    warningText: `Heads up: ${names} is already working on "${collaborators[0].title}".`,
  };
}
