/**
 * Pure Monday.com board classifier and item-to-canonical mappers.
 *
 * Classifies boards as `'grant'` or `'constituent'` from board titles and
 * column metadata (`numbers`, `status`, `date`, `email`, `phone`), and projects
 * raw Monday items into `CanonicalGrantApplication`, `CanonicalConstituent`, or
 * `QuarantinedRecord` with zero silent row drops. No `any`. No em dashes.
 */

import type { CanonicalConstituent } from '../adapters/mappers/canonical.ts';
import type { CanonicalGrantApplication } from '../adapters/mappers/canonicalGrants.ts';
import { TRANSFORMS } from '../connectors/transforms.ts';
import type { QuarantinedRecord } from './types.ts';

export interface MondayColumnMeta {
  id: string;
  title: string;
  type: string;
}

export interface MondayBoardMeta {
  id: string;
  name: string;
  itemsCount: number;
  columns: MondayColumnMeta[];
  kind: 'grant' | 'constituent';
}

export interface MondayColumnValue {
  id: string;
  type?: string;
  text?: string | null;
  value?: string | null;
}

export interface MondayRawItem {
  id?: string | number | null;
  name?: string | null;
  updated_at?: string | null;
  column_values?: MondayColumnValue[] | null;
}

function asObj(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function str(v: unknown): string | undefined {
  if (typeof v === 'string') return v.trim() || undefined;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return undefined;
}

export function classifyMondayBoard(
  name: string,
  columns: ReadonlyArray<MondayColumnMeta>,
): 'grant' | 'constituent' {
  const boardTitle = name.toLowerCase();
  if (/donor|contact|constituent|people|supporter|directory|crm|member/i.test(boardTitle)) {
    return 'constituent';
  }
  if (/grant|award|proposal|funder|application|rfp|pipeline|submitt/i.test(boardTitle)) {
    return 'grant';
  }
  const types = new Set(columns.map((c) => c.type.toLowerCase()));
  const titles = columns.map((c) => c.title.toLowerCase()).join(' ');
  const hasContactCols = types.has('email') || types.has('phone');
  const hasGrantCols =
    types.has('numbers') &&
    (types.has('status') ||
      types.has('date') ||
      /amount|request|award|funder|deadline/i.test(titles));
  if (hasGrantCols && !hasContactCols) return 'grant';
  if (hasContactCols && !/grant|award|funder/i.test(titles)) return 'constituent';
  return hasGrantCols ? 'grant' : 'constituent';
}

function extractColumnText(cv: MondayColumnValue): string | undefined {
  const direct = str(cv.text);
  if (direct) return direct;
  const rawVal = str(cv.value);
  if (!rawVal) return undefined;
  try {
    const parsed: unknown = JSON.parse(rawVal);
    if (typeof parsed === 'string' || typeof parsed === 'number') return str(parsed);
    const obj = asObj(parsed);
    return str(obj.email) ?? str(obj.phone) ?? str(obj.date) ?? str(obj.label) ?? str(obj.text);
  } catch {
    return rawVal;
  }
}

export function projectMondayBoardItems(
  board: MondayBoardMeta,
  items: ReadonlyArray<MondayRawItem>,
): {
  grants: CanonicalGrantApplication[];
  constituents: CanonicalConstituent[];
  quarantined: QuarantinedRecord[];
} {
  const colById = new Map(board.columns.map((c) => [c.id, c]));
  const grants: CanonicalGrantApplication[] = [];
  const constituents: CanonicalConstituent[] = [];
  const quarantined: QuarantinedRecord[] = [];

  for (const rawItem of items) {
    const externalId = str(rawItem?.id);
    const itemName = str(rawItem?.name);
    if (!externalId || !itemName) {
      quarantined.push({
        external_id: externalId ?? 'missing_id',
        board_id: board.id,
        phase: 'boards',
        message: !externalId ? 'Monday item is missing id' : 'Monday item has blank name',
      });
      continue;
    }

    const colValues = Array.isArray(rawItem.column_values) ? rawItem.column_values : [];
    const enriched = colValues.map((cv) => {
      const meta = colById.get(String(cv.id ?? ''));
      return {
        id: String(cv.id ?? ''),
        title: (meta?.title ?? String(cv.id ?? '')).toLowerCase(),
        type: (meta?.type ?? cv.type ?? 'text').toLowerCase(),
        text: extractColumnText(cv),
      };
    });

    const sourceUpdatedAt =
      (TRANSFORMS.isoTimestamp(rawItem.updated_at, {}) as string | null) ?? undefined;
    const rawSnapshot: Record<string, unknown> = {
      ...asObj(rawItem),
      board_id: board.id,
      board_name: board.name,
    };

    if (board.kind === 'grant') {
      let amountRequested: number | undefined;
      let amountAwarded: number | undefined;
      let status: string | undefined;
      let funderName: string | undefined;
      let deadline: string | undefined;
      let submittedAt: string | undefined;
      let decidedAt: string | undefined;
      let badReason: string | null = null;

      for (const col of enriched) {
        if (!col.text) continue;
        const isNumberCol =
          col.type === 'numbers' ||
          col.type === 'numeric' ||
          /amount|request|award|grant/i.test(col.title);
        if (isNumberCol) {
          const parsedAmt = TRANSFORMS.parseAmount(col.text, {}) as number | null;
          if (parsedAmt === null || parsedAmt < 0) {
            badReason = `Invalid grant amount '${col.text}' in column '${col.title || col.id}'`;
            break;
          }
          if (/award|won|approv/i.test(col.title)) amountAwarded = parsedAmt;
          else if (amountRequested === undefined) amountRequested = parsedAmt;
          continue;
        }
        if (col.type === 'status' || /status|stage/i.test(col.title)) {
          status = status ?? col.text;
        } else if (col.type === 'date' || /date|deadline|due|submit|decid/i.test(col.title)) {
          const iso = TRANSFORMS.isoTimestamp(col.text, {}) as string | null;
          if (!iso) {
            badReason = `Invalid grant date '${col.text}' in column '${col.title || col.id}'`;
            break;
          }
          if (/submit|sent|applied/i.test(col.title)) submittedAt = iso;
          else if (/decid|decision/i.test(col.title)) decidedAt = iso;
          else deadline = deadline ?? iso;
        } else if (/funder|foundation|sponsor|agency|org/i.test(col.title)) {
          funderName = funderName ?? col.text;
        }
      }

      if (badReason) {
        quarantined.push({
          external_id: externalId,
          board_id: board.id,
          phase: 'boards',
          message: badReason,
        });
        continue;
      }

      grants.push({
        external_id: externalId,
        opportunity_title: itemName,
        opportunity_external_id: board.id,
        funder_name: funderName ?? board.name,
        status,
        amount_requested: amountRequested,
        amount_awarded: amountAwarded,
        submitted_at: submittedAt,
        decided_at: decidedAt,
        deadline,
        source_updated_at: sourceUpdatedAt,
        source_record: rawSnapshot,
      });
    } else {
      let email: string | undefined;
      let phone: string | undefined;
      let orgName: string | undefined;
      let notesSummary: string | undefined;
      let entityKind: 'person' | 'organization' = 'person';
      let badReason: string | null = null;

      for (const col of enriched) {
        if (!col.text) continue;
        if (col.type === 'email' || /email/i.test(col.title)) {
          const norm = TRANSFORMS.normalizeEmail(col.text, {}) as string | null;
          if (!norm) {
            badReason = `Invalid email '${col.text}' in column '${col.title || col.id}'`;
            break;
          }
          email = email ?? norm;
        } else if (col.type === 'phone' || /phone|mobile|tel/i.test(col.title)) {
          phone = phone ?? col.text;
        } else if (/org|company|account|foundation|employer/i.test(col.title)) {
          orgName = orgName ?? col.text;
        } else if (/type|kind/i.test(col.title) && /org|compan|foundation/i.test(col.text)) {
          entityKind = 'organization';
        } else if (/note|summary|comment|bio/i.test(col.title)) {
          notesSummary = notesSummary ?? col.text;
        }
      }

      if (badReason) {
        quarantined.push({
          external_id: externalId,
          board_id: board.id,
          phase: 'boards',
          message: badReason,
        });
        continue;
      }

      const nameParts = itemName.split(/\s+/);
      const firstName = entityKind === 'person' ? nameParts[0] : undefined;
      const lastName =
        entityKind === 'person' && nameParts.length > 1 ? nameParts.slice(1).join(' ') : undefined;

      constituents.push({
        external_id: externalId,
        entity_type: entityKind,
        first_name: firstName,
        last_name: lastName,
        name: itemName,
        email,
        phone,
        org_name: orgName,
        notes_summary: notesSummary,
        source_updated_at: sourceUpdatedAt,
        source_record: rawSnapshot,
      });
    }
  }

  return { grants, constituents, quarantined };
}
