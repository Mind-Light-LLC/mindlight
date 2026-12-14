/**
 * One read on the receipt: the tool that ran and how many records its payload
 * fed the model. Declared here rather than imported from the envelope mirror so
 * this module narrows an untyped `meta` without depending on the wire type
 * landing first; the shapes are the same by construction and the mirror is the
 * contract (`PhilTurnReceiptRead`, `PhilTurnReceiptHandback` in src/types/philEnvelope.ts).
 */
export interface PhilTurnReceiptRead {
  tool: string;
  records: number;
}

/** The specialist that stepped back on a handback, with its own reason. */
export interface PhilTurnReceiptHandback {
  skill: string;
  reason: string;
}

/**
 * The named sub-agent that handled the turn (`meta.subAgent`): the name a
 * person reads ("Phil Grants") and whether its own loop finished.
 */
export interface PhilTurnReceiptSubAgent {
  label: string;
  finished: boolean;
}

/**
 * The turn receipt a completed v3 envelope carries on `meta`: which tools Phil
 * was offered, which it called, how many records each read fed it, and the
 * specialist that stepped back (with its own reason) when `assist` answered on
 * a handback. Narrowed here from the untyped `data.meta` the finalize path
 * holds, and again from storage on reload, so the disclosure never renders a
 * field it did not verify. Every field is additive on the wire: an envelope
 * older than the receipt yields `null` here and the disclosure is unchanged.
 *
 * Bounded on ingest: a receipt is display data, so a runaway list is cut rather
 * than rendered. No answer text is ever read from it. No `any`.
 */

export interface PhilTurnReceipt {
  toolsOffered: string[];
  toolsCalled: string[];
  recordsConsulted: PhilTurnReceiptRead[];
  handback: PhilTurnReceiptHandback | null;
  /** Present only when a sub-agent handled the turn. */
  subAgent?: PhilTurnReceiptSubAgent;
}

const TOOLS_CAP = 64;
const RECORDS_CAP = 64;
const REASON_CAP = 600;
const LABEL_CAP = 60;

function stringList(value: unknown, cap: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.trim().length > 0) out.push(item.trim());
    if (out.length >= cap) break;
  }
  return out;
}

function recordList(value: unknown): PhilTurnReceiptRead[] {
  if (!Array.isArray(value)) return [];
  const out: PhilTurnReceiptRead[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const row = item as { tool?: unknown; records?: unknown };
    if (typeof row.tool !== 'string' || row.tool.trim().length === 0) continue;
    if (typeof row.records !== 'number' || !Number.isFinite(row.records)) continue;
    out.push({ tool: row.tool.trim(), records: Math.max(0, Math.floor(row.records)) });
    if (out.length >= RECORDS_CAP) break;
  }
  return out;
}

function handback(value: unknown): PhilTurnReceiptHandback | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as { skill?: unknown; reason?: unknown };
  if (typeof row.skill !== 'string' || row.skill.trim().length === 0) return null;
  if (typeof row.reason !== 'string' || row.reason.trim().length === 0) return null;
  return { skill: row.skill.trim(), reason: row.reason.trim().slice(0, REASON_CAP) };
}

function subAgent(value: unknown): PhilTurnReceiptSubAgent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as { label?: unknown; stop?: unknown };
  if (typeof row.label !== 'string' || row.label.trim().length === 0) return null;
  const finished = row.stop === 'final' || row.stop === 'budget_finalized';
  return { label: row.label.trim().slice(0, LABEL_CAP), finished };
}

/**
 * Read the receipt off an envelope `meta` (or a persisted `turnReceipt`).
 * Returns `null` when nothing receipt-shaped is present, so an absent receipt
 * and a malformed one both render nothing rather than an empty section.
 */
export function readPhilTurnReceipt(meta: unknown): PhilTurnReceipt | null {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null;
  const source = meta as Record<string, unknown>;
  const receipt: PhilTurnReceipt = {
    toolsOffered: stringList(source.toolsOffered, TOOLS_CAP),
    toolsCalled: stringList(source.toolsCalled, TOOLS_CAP),
    recordsConsulted: recordList(source.recordsConsulted),
    handback: handback(source.handback),
  };
  const handledBy = subAgent(source.subAgent);
  if (handledBy) receipt.subAgent = handledBy;
  const present =
    Array.isArray(source.toolsOffered) ||
    Array.isArray(source.toolsCalled) ||
    Array.isArray(source.recordsConsulted) ||
    receipt.handback !== null ||
    handledBy !== null;
  return present ? receipt : null;
}

/** Sum of records across the receipt, for the one-line summary. */
export function receiptRecordTotal(receipt: PhilTurnReceipt): number {
  return receipt.recordsConsulted.reduce((total, entry) => total + entry.records, 0);
}
