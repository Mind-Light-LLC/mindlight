import { missionLedger } from '@api';
import type { StagedCommitAction } from './stagedCommitAction';

/**
 * What a staged `mission_edit` would REPLACE.
 *
 * The approval card used to show `field -> newValue` and nothing else, so the
 * person approving a change to their mission statement could not see the
 * sentence they were about to lose without leaving the chat. An agent that
 * cannot show its diff before the approval card contradicts the attestation
 * the product is built on (item 2 of the 2026-09-14 trust list), so the card
 * now reads the current value through the same ledger the edit will write.
 *
 * The read is injected into the card (it never imports `@api` itself) and is
 * honest about the three outcomes: the current text, an empty field (`null`,
 * rendered as "empty"), or a failed read (`ok: false`, and the card shows no
 * "now" line rather than a guess).
 */

export type StagedEditCurrentValue = { ok: true; value: string | null } | { ok: false };

type MissionEdit = Extract<StagedCommitAction, { kind: 'mission_edit' }>;

/** A row's field as text, or null when it is absent or blank. Pure. */
export function fieldFromRow(row: unknown, field: string): string | null {
  if (typeof row !== 'object' || row === null || Array.isArray(row)) return null;
  const value = (row as Record<string, unknown>)[field];
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value.trim() ? value : null;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.length ? value.map((v) => String(v)).join(', ') : null;
  return null;
}

type Reader = {
  getMission: typeof missionLedger.getMission;
  listPillars: typeof missionLedger.listPillars;
  listAspirations: typeof missionLedger.listAspirations;
  getVoiceProfile: typeof missionLedger.getVoiceProfile;
};

/**
 * Resolve the current value of the field a `mission_edit` targets. `pillar` and
 * `aspiration` edits name their row by `entityId`; `mission` and `voice_profile`
 * are one row per organization.
 */
export async function readStagedEditCurrentValue(
  nonprofitId: string | null | undefined,
  action: MissionEdit,
  reader: Reader = missionLedger,
): Promise<StagedEditCurrentValue> {
  if (!nonprofitId) return { ok: false };
  try {
    switch (action.section) {
      case 'mission': {
        const { data, error } = await reader.getMission(nonprofitId);
        if (error) return { ok: false };
        return { ok: true, value: fieldFromRow(data, action.field) };
      }
      case 'voice_profile': {
        const { data, error } = await reader.getVoiceProfile(nonprofitId);
        if (error) return { ok: false };
        return { ok: true, value: fieldFromRow(data, action.field) };
      }
      case 'pillar': {
        const { data, error } = await reader.listPillars(nonprofitId, { includeArchived: true });
        if (error) return { ok: false };
        const row = (data ?? []).find((r) => r.id === action.entityId);
        return row ? { ok: true, value: fieldFromRow(row, action.field) } : { ok: false };
      }
      case 'aspiration': {
        const { data, error } = await reader.listAspirations(nonprofitId, {
          includeRetired: true,
        });
        if (error) return { ok: false };
        const row = (data ?? []).find((r) => r.id === action.entityId);
        return row ? { ok: true, value: fieldFromRow(row, action.field) } : { ok: false };
      }
      default:
        return { ok: false };
    }
  } catch {
    return { ok: false };
  }
}
