/**
 * Pure rules for the Phil answer anatomy (the 10/19 answer standard, drawn from
 * the homepage hero card): a working line, one lead sentence, at most one
 * figure or table, a source line, one action card, follow-up chips, and one
 * Details fold for everything else.
 *
 * Two decisions live here so the message body stays a layout:
 *  - what the working line says once a turn is done, built only from what the
 *    turn carried ("Checked 8 records in Finance"), never a guess;
 *  - which blocks stay inline and which fold into Details. Only the first
 *    figure (`metric`) or `table` stays in the answer; any later one moves to
 *    Details, so it is still one click away and nothing becomes unreachable.
 *
 * No `any`.
 */
import type { PhilBlock } from '@/types/philEnvelope';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';
import { friendlyToolLabel, philLiveToolStepText } from '../../hooks/philLiveToolStepLabels';
import { receiptRecordTotal, type PhilTurnReceipt } from '../../runtime/philTurnReceipt';
import type { PhilRenderableMessage } from './philAssistantMessageRenderTypes';
import { PHIL_STEP_DOT, formatStepSeconds } from './philStepsFoldSummary';

/** "Donors", "Donors and Finances", "Donors, Grants and Finances". */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The areas the finished reads consulted, once each, in order. */
function readAreas(steps: ReadonlyArray<PhilLiveToolStep>): string[] {
  const areas: string[] = [];
  for (const step of steps) {
    if (step.status !== 'done' || step.ok === false || step.toolClass !== 'read') continue;
    const surface = step.surface?.trim();
    if (surface && !areas.includes(surface)) areas.push(surface);
  }
  return areas;
}

function stepCountLine(count: number): string {
  return `Worked through ${count} step${count === 1 ? '' : 's'}`;
}

/**
 * The words of the trace line. With a receipt it counts the records the reads
 * fed Phil ("Checked 8 records in Finance"); without one it names the areas the
 * reads consulted ("Read Donors and Finances"); with neither it falls back to
 * the step count. Null when the turn ran nothing.
 */
export function philWorkingSummary(
  steps: ReadonlyArray<PhilLiveToolStep>,
  receipt: PhilTurnReceipt | null = null,
): string | null {
  const list = Array.isArray(steps) ? steps : [];
  const toolSteps = list.filter((step) => step.kind !== 'interpretation');
  const areas = readAreas(toolSteps);
  const where = areas.length > 0 ? ` in ${joinNames(areas)}` : '';
  if (receipt && receipt.recordsConsulted.length > 0) {
    const total = receiptRecordTotal(receipt);
    if (total === 0) return `Found no records${where}`;
    return `Checked ${total} record${total === 1 ? '' : 's'}${where}`;
  }
  if (toolSteps.length === 0) return null;
  if (areas.length > 0) return `Read ${joinNames(areas)}`;
  return stepCountLine(toolSteps.length);
}

/** A measured duration with a space before the unit, as the trace line reads ("0.8 s"). */
export function formatTraceSeconds(durationMs: number | undefined): string | null {
  const text = formatStepSeconds(durationMs);
  return text ? text.replace(/s$/, ' s') : null;
}

/** One row of the opened trace: what ran, and the facts it reported. */
export interface PhilTraceRow {
  key: string;
  text: string;
  detail: string | null;
  kind?: 'tool' | 'interpretation';
}

/** The quiet line above an answer, and the rows it opens to. */
export interface PhilTraceLine {
  summary: string;
  /** The sum of the measured step durations, not wall time; null when none was measured. */
  seconds: string | null;
  rows: PhilTraceRow[];
}

export interface PhilTraceInput {
  steps: ReadonlyArray<PhilLiveToolStep>;
  receipt?: PhilTurnReceipt | null;
  /** Tool, skill and web traces the envelope carried, already worded. */
  extraRows?: ReadonlyArray<string>;
}

function recordCount(records: number | null): string | null {
  if (records === null) return null;
  return `${records} record${records === 1 ? '' : 's'}`;
}

function joinDetail(parts: Array<string | null | undefined>): string | null {
  const kept = parts.filter((part): part is string => typeof part === 'string' && part.length > 0);
  return kept.length > 0 ? kept.join(PHIL_STEP_DOT) : null;
}

function traceRows(
  steps: ReadonlyArray<PhilLiveToolStep>,
  receipt: PhilTurnReceipt | null,
  extraRows: ReadonlyArray<string>,
): PhilTraceRow[] {
  // Each step takes the first receipt read of its own tool, so two calls to one
  // tool keep their own counts and nothing is counted twice.
  const reads = receipt ? [...receipt.recordsConsulted] : [];
  const take = (tool: string): number | null => {
    const at = reads.findIndex((read) => read.tool === tool);
    if (at === -1) return null;
    return reads.splice(at, 1)[0].records;
  };
  const rows: PhilTraceRow[] = [];
  for (const step of steps) {
    if (step.kind === 'interpretation') {
      const text = (step.progressNote ?? step.label).trim();
      if (!text) continue;
      rows.push({
        key: step.toolInvocationId,
        text,
        detail: joinDetail([formatTraceSeconds(step.durationMs)]),
        kind: 'interpretation',
      });
      continue;
    }
    rows.push({
      key: step.toolInvocationId,
      text: philLiveToolStepText(step),
      detail: joinDetail([
        step.surface,
        recordCount(take(step.toolName)),
        formatTraceSeconds(step.durationMs),
      ]),
      kind: 'tool',
    });
  }
  // Reads on the receipt that no step carried (a turn reloaded without its log).
  reads.forEach((read, index) => {
    rows.push({
      key: `receipt-${index}-${read.tool}`,
      text: friendlyToolLabel(read.tool),
      detail: recordCount(read.records),
    });
  });
  extraRows.forEach((text, index) => rows.push({ key: `trace-${index}`, text, detail: null }));
  return rows;
}

/** The trace line for a finished turn, or null when it ran nothing. */
export function philTraceLine({
  steps,
  receipt = null,
  extraRows = [],
}: PhilTraceInput): PhilTraceLine | null {
  const list = Array.isArray(steps) ? steps : [];
  const toolSteps = list.filter((step) => step.kind !== 'interpretation');
  const rows = traceRows(list, receipt, extraRows);
  const summary =
    philWorkingSummary(list, receipt) ?? (rows.length > 0 ? stepCountLine(rows.length) : null);
  if (!summary) return null;
  const measured = toolSteps
    .map((step) => step.durationMs)
    .filter((ms): ms is number => typeof ms === 'number' && Number.isFinite(ms) && ms > 0);
  const seconds =
    measured.length > 0 ? formatTraceSeconds(measured.reduce((sum, ms) => sum + ms, 0)) : null;
  return { summary, seconds, rows };
}

/** A block that draws a figure or a table: the kinds the anatomy allows one of. */
export function isFigureBlock(block: PhilBlock): boolean {
  const kind = (block as { kind?: unknown }).kind;
  return kind === 'metric' || kind === 'table';
}

export interface PhilAnswerBlockSplit {
  /** Blocks that render in the answer, in their original order. */
  inline: PhilBlock[];
  /** Figures and tables after the first, in their original order, for Details. */
  folded: PhilBlock[];
}

/** Keep all figures and tables inline in the main answer so nothing is hidden behind Details. */
export function splitAnswerBlocks(blocks: ReadonlyArray<PhilBlock>): PhilAnswerBlockSplit {
  return { inline: [...blocks], folded: [] };
}

/** What the body knows beyond the message itself. */
export interface PhilAnswerDetailsContext {
  isStreaming: boolean;
  foldedBlockCount: number;
  /** DEV only: plan steps exist but the execute flag is off. */
  showLamFlagHint: boolean;
  /** The rating row shows for any answer with text in an organization. */
  canRate: boolean;
}

/**
 * True only when explicitly folded blocks or a DEV flag hint exist. Normal chat
 * turns render all tables and metrics inline and do not show a Details toggle.
 */
export function philAnswerOffersDetails(
  _msg: PhilRenderableMessage,
  context: PhilAnswerDetailsContext,
): boolean {
  return context.foldedBlockCount > 0 || context.showLamFlagHint;
}

export interface AssistantAnswerBeat {
  id: string;
  kind: 'findings' | 'proposal' | 'prose';
  markdown: string;
}

const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/;
const HR_RULE_RE = /^ {0,3}(?:(?:-[ \t]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})$/;
const SECTION_HEADING_RE = /^ {0,3}#{2,3}[ \t]+\S/;
const ANY_HEADING_RE = /^ {0,3}#{1,6}[ \t]+\S/;

const PROPOSAL_TRANSITION_RE =
  /^(?:here(?:'s|\s+is)\s+what\s+i(?:'d|\s+would)\s+propose|proposed\s+programs?|next,\s*i\s+staged|what\s+i(?:'d|\s+would)\s+propose|what\s+i\s+staged)\b/i;

const PROPOSAL_HEADING_OR_LEAD_RE =
  /\b(?:proposed\s+programs?|proposal|here(?:'s|\s+is)\s+what\s+i(?:'d|\s+would)\s+propose|what\s+i(?:'d|\s+would)\s+propose|next,?\s*i\s+staged|what\s+i\s+staged|staged\s+(?:actions?|changes?|programs?|drafts?|updates?)|recommended?\s+(?:next\s+)?steps?|suggested\s+(?:programs?|changes?|next\s+steps?))\b/i;

const FINDINGS_HEADING_RE =
  /\b(?:findings?|what\s+i\s+found|evidence|observations?|summary|overview|analysis|assessment|audit|current\s+state)\b/i;

const FINDINGS_LEAD_RE =
  /^(?:findings?|what\s+i\s+found|evidence|here(?:'s|\s+is)\s+what\s+i\s+found|based\s+on\s+(?:your|the)\s+(?:records?|data|grants?|donors?|ledger|evidence)|summary:|overview:)\b/i;

function normalizeBeatLine(line: string): string {
  return line
    .trim()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[*_]+\s*/, '')
    .replace(/\s*[*_]+$/, '');
}

function hasNonHeadingContent(lines: ReadonlyArray<string>): boolean {
  return lines.some((line) => {
    const trimmed = line.trim();
    return trimmed.length > 0 && !ANY_HEADING_RE.test(trimmed);
  });
}

function classifyBeatKind(markdown: string): AssistantAnswerBeat['kind'] {
  const firstNonEmpty =
    markdown
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? '';
  const normalizedFirst = normalizeBeatLine(firstNonEmpty);
  if (PROPOSAL_HEADING_OR_LEAD_RE.test(normalizedFirst)) return 'proposal';
  if (ANY_HEADING_RE.test(firstNonEmpty) && FINDINGS_HEADING_RE.test(normalizedFirst)) {
    return 'findings';
  }
  if (FINDINGS_LEAD_RE.test(normalizedFirst)) return 'findings';
  return 'prose';
}

/**
 * Split settled multi-section markdown into sequential answer beats on horizontal
 * rules, level-2/3 headings, or proposal/staging transition paragraphs.
 * Short single-section prose stays a single beat so plain answers remain unadorned.
 */
export function splitAssistantAnswerBeats(content: string): AssistantAnswerBeat[] {
  if (typeof content !== 'string' || !content.trim()) return [];
  const lines = content.replace(/\r\n?/g, '\n').split('\n');
  const rawSections: string[] = [];
  let current: string[] = [];
  let fenceChar: '`' | '~' | null = null;
  let fenceLen = 0;

  const flushCurrent = () => {
    const section = current.join('\n').trim();
    if (section.length > 0) rawSections.push(section);
    current = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (fenceChar !== null) {
      current.push(line);
      const trimmed = line.trimEnd();
      const closeMatch = trimmed.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
        fenceChar = null;
        fenceLen = 0;
      }
      continue;
    }

    const openMatch = line.match(FENCE_OPEN_RE);
    if (openMatch) {
      fenceChar = openMatch[1][0] as '`' | '~';
      fenceLen = openMatch[1].length;
      current.push(line);
      continue;
    }

    const trimmedEnd = line.trimEnd();
    if (HR_RULE_RE.test(trimmedEnd)) {
      flushCurrent();
      continue;
    }

    if (SECTION_HEADING_RE.test(trimmedEnd)) {
      if (current.some((entry) => entry.trim().length > 0)) {
        flushCurrent();
      }
      current.push(line);
      continue;
    }

    const prevWasBlank = i > 0 && lines[i - 1].trim().length === 0;
    if (
      prevWasBlank &&
      hasNonHeadingContent(current) &&
      PROPOSAL_TRANSITION_RE.test(normalizeBeatLine(trimmedEnd))
    ) {
      flushCurrent();
      current.push(line);
      continue;
    }

    current.push(line);
  }
  flushCurrent();

  return rawSections.map((markdown, index) => ({
    id: `beat-${index}`,
    kind: classifyBeatKind(markdown),
    markdown,
  }));
}
