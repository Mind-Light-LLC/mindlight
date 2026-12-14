/**
 * "What Phil ran" (`phil`, 2x1 to 2x2). Pure. What Phil finished in the last seven days and
 * what is running, from the ledger its pop-up, `TasksSurface`, lists, so the two agree. A run
 * is a draft carried out, or a job that completed or failed; a declined or cancelled draft
 * never ran. The ledger holds no standing task's level, so the face leaves it off and the
 * larger sizes say where it is set.
 */
import type { AgentTaskRecord } from '@features/agent-tasks';
import { firstSentence } from '../../../firstSentence';
import type { FaceFigure, FaceModel, FaceSize } from '../../data/HomePageDataProvider';
import type { HomePageData } from '../../data/HomePageDataProvider';

export interface PhilRunRow {
  /** The ledger record id, `work_item:<id>` or `job:<id>`. */
  id: string;
  title: string;
  /** The tab the run acted on. The face component names it. */
  tab: string;
  status: 'running' | 'done' | 'failed';
  /** When it started, while running, or when it finished. */
  at: string;
  /** Why it failed, or the first sentence of what it was for. */
  detail: string | null;
}

export interface PhilReady {
  /** Runs finished in the last seven days. Zero is a real answer and shows as one. */
  figure: FaceFigure;
  line: string;
  /** A run failed in the last seven days, and a person should look at it. */
  needsPerson: boolean;
  /** Running first, then finished, newest first, as many as the size names. */
  rows: PhilRunRow[];
  hiddenCount: number;
  /** Tall and large: what the face does not show, in one plain sentence. */
  note: string | null;
}

export type PhilFace = FaceModel<PhilReady>;
export type PhilInput = Pick<HomePageData, 'ledger' | 'reads'>;

/** How many runs each size names. The card is 2x1 at least, so 1x1 and tall are guards. */
const ROWS: Record<FaceSize, number> = { '1x1': 0, wide: 2, tall: 5, large: 5 };
const WINDOW_MS = 7 * 86_400_000;
const RAN = new Set(['executed', 'completed', 'failed']); // a declined draft never ran
const NO_LEVEL = 'How much Phil may do on its own is set on each task, on the page it runs on.';

export const PHIL_EMPTY_TITLE = 'Phil has not run yet';
export const PHIL_EMPTY_SENTENCE =
  'Finished drafts and jobs Phil carries out for this organization show up here.';
export const PHIL_EMPTY_PROMPT =
  'What should you take on first for this organization? Look at grants, money, and tasks, and say what you can do from the record.';
const plural = (count: number, one: string, many: string): string => (count === 1 ? one : many);

function finishedSince(record: AgentTaskRecord, since: number): boolean {
  const at = Date.parse(record.resolvedAt ?? record.updatedAt);
  return RAN.has(record.resolution ?? '') && Number.isFinite(at) && at >= since;
}

function toRow(record: AgentTaskRecord): PhilRunRow {
  const running = record.status === 'running';
  const failed = record.resolution === 'failed';
  return {
    id: record.id,
    title: record.title,
    tab: record.workspaceTabId,
    status: running ? 'running' : failed ? 'failed' : 'done',
    at: running ? record.createdAt : (record.resolvedAt ?? record.updatedAt),
    detail: failed ? record.failureNote : firstSentence(record.description) || null,
  };
}

function lineFor(failed: number, running: number, ran: number): string {
  if (failed > 0) return `${failed} failed and ${plural(failed, 'needs', 'need')} a look.`;
  if (running > 0) return `${running} ${plural(running, 'is', 'are')} running.`;
  return ran > 0 ? 'Nothing is running now.' : 'Nothing ran in the last seven days.';
}

/** The `phil` face at a size. `now` sets the seven-day window. */
export function philFace(input: PhilInput, size: FaceSize, now = new Date()): PhilFace {
  const read = input.reads.ledger.state;
  if (read === 'loading') return { state: 'loading' };
  if (read === 'failed') return { state: 'failed', sentence: 'Could not load what Phil ran.' };
  const { approvals, running, recent } = input.ledger;
  if (approvals.length + running.length + recent.length === 0) {
    return { state: 'empty', sentence: PHIL_EMPTY_SENTENCE };
  }
  const ran = recent.filter((record) => finishedSince(record, now.getTime() - WINDOW_MS));
  const failed = ran.filter((record) => record.resolution === 'failed').length;
  const listed = [...running, ...ran];
  const rows = listed.slice(0, ROWS[size]).map(toRow);
  return {
    state: 'ready',
    figure: {
      value: ran.length,
      unit: `${plural(ran.length, 'run', 'runs')} in the last seven days`,
    },
    line: lineFor(failed, running.length, ran.length),
    needsPerson: failed > 0,
    rows,
    hiddenCount: listed.length - rows.length,
    note: size === 'tall' || size === 'large' ? NO_LEVEL : null,
  };
}
