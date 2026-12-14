/**
 * Board policy check for the grant `review_checks` card (Edge / Deno runtime).
 *
 * Dishant decision #10, 2026-12-10, option A: read the org's uploaded board policy
 * and cite the passage the check relies on. No settings rule, no migration.
 *
 *   - No board policy file the asker can see: `unknown`.
 *   - Policy files, but no passage about board approval of grants: `unknown`.
 *   - A passage with a dollar threshold the request is under: `pass`, citing it.
 *   - The request needs board approval: the check states what the passage requires
 *     and whether a matching approval record exists. The open question "what counts
 *     as board approval on file" takes the default: a passage in uploaded board
 *     minutes or a resolution that names this funder. A record that approves it
 *     passes; one that declines it, or approves less than the request, flags; no
 *     record found is `unknown` ("not found on file", never "no approval exists"),
 *     and the card adds a person item: Phil cannot give board approval.
 *
 * Every pass or flag cites the policy passage (a `chunk` citation with its file
 * locator); the shared builder turns an uncited row into `unknown` again.
 *
 * Domain fact (the org's own policy text), no model fact: passages are picked and
 * thresholds read with fixed patterns, never by a model, and nothing is persisted.
 * Pure apart from the injected port read. No `any`, no em dashes.
 */

import type { PhilV3Card } from '../envelope.ts';
import type { PhilChunkLocator, PhilV3Citation } from '../citation.ts';
import { validateCard } from '../cards.io.ts';
import { money } from '../skills/grantReviewBudget.io.ts';
import {
  cleanReviewText,
  normalizeReviewCheck,
  REVIEW_CHECKS_MAX,
  REVIEW_NEEDS_PERSON_MAX,
  type ReviewCheck,
  type ReviewNeedsPerson,
  unknownCheck,
} from './reviewChecksCard.ts';

export const BOARD_POLICY_CHECK_ID = 'board_policy';
const LABEL = 'Board approval follows the board policy';

/** An uploaded file (`workspace_files`) whose title marks it as policy or minutes. */
export interface BoardPolicyFile {
  fileId: string;
  title: string;
}

/** One indexed chunk (`phil_knowledge_chunks`) of such a file. */
export interface BoardPolicyChunk {
  chunkId: string;
  fileId: string;
  text: string;
  locator?: PhilChunkLocator;
}

export interface BoardPolicyDocs {
  files: readonly BoardPolicyFile[];
  chunks: readonly BoardPolicyChunk[];
}

/** The read grant_review's port spreads in. Null means the read failed. */
export interface GrantReviewPolicySource {
  loadBoardPolicyDocs?(nonprofitId: string): Promise<BoardPolicyDocs | null>;
}

/** Titles that mark a record of a board decision, checked before policy titles. */
export const RECORD_TITLE = /\b(minutes|resolutions?|consent)\b/i;
/** Titles that mark a policy document. */
export const POLICY_TITLE = /(polic|bylaw|governance|authorit|delegat|\bboard\b)/i;

const BOARD = /\bboard\b/i;
const APPROVAL = /(approv|authori[sz]|\bvote|resolution|consent)/i;
const GRANT_SCOPE = /(grant|application|proposal|contract|agreement|funding|award)/i;
const RECORD_YES = /(approv|authori[sz]|resolved|ratif)/i;
const RECORD_NO =
  /(not approve|declin|reject|denied|tabled|postpone|did not|voted against|withdr[ae]w)/i;
const INCLUSIVE = /(or more|at least|equal to or|and above|or greater|and over)/i;
const MONEY = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(k\b|thousand|m\b|million)?/i;
const INDEXER_PREAMBLE = /^(the organization uploaded a file titled|file contents:)/i;
const QUOTE_MAX = 90;

interface Passage {
  chunk: BoardPolicyChunk;
  title: string;
  sentence: string;
}

/** First dollar amount in a sentence, scaled for "k" and "million". */
export function parseMoney(sentence: string): number | null {
  const m = MONEY.exec(sentence);
  if (!m) return null;
  const base = Number(`${m[1].replace(/,/g, '')}${m[2] ?? ''}`);
  if (!Number.isFinite(base)) return null;
  const unit = (m[3] ?? '').toLowerCase();
  if (unit === 'k' || unit === 'thousand') return base * 1_000;
  if (unit === 'm' || unit === 'million') return base * 1_000_000;
  return base;
}

/** Sentences of a chunk, without the indexer's "uploaded a file titled" lines. */
export function sentencesOf(text: string): string[] {
  return text
    .split(/\n+/)
    .filter((line) => !INDEXER_PREAMBLE.test(line.trim()))
    .flatMap((line) => line.split(/(?<=[.;!?])\s+/))
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function passages(docs: BoardPolicyDocs, files: readonly BoardPolicyFile[]): Passage[] {
  const titles = new Map(files.map((f) => [f.fileId, f.title]));
  const out: Passage[] = [];
  for (const chunk of docs.chunks) {
    const title = titles.get(chunk.fileId);
    if (title === undefined) continue;
    for (const sentence of sentencesOf(chunk.text)) out.push({ chunk, title, sentence });
  }
  return out;
}

/** The policy passage about board approval of grants; one with an amount first. */
export function findPolicyPassage(docs: BoardPolicyDocs): Passage | null {
  const files = docs.files.filter((f) => !RECORD_TITLE.test(f.title));
  const hits = passages(docs, files).filter(
    (p) => BOARD.test(p.sentence) && APPROVAL.test(p.sentence) && GRANT_SCOPE.test(p.sentence),
  );
  return hits.find((p) => parseMoney(p.sentence) !== null) ?? hits[0] ?? null;
}

/** A minutes or resolution passage that names this funder and records a decision. */
export function findApprovalRecord(docs: BoardPolicyDocs, funder: string | null): Passage | null {
  const name = (funder ?? '').trim().toLowerCase();
  if (name.length < 3) return null;
  const files = docs.files.filter((f) => RECORD_TITLE.test(f.title));
  return (
    passages(docs, files).find(
      (p) =>
        p.sentence.toLowerCase().includes(name) &&
        (RECORD_YES.test(p.sentence) || RECORD_NO.test(p.sentence)),
    ) ?? null
  );
}

function cite(p: Passage): PhilV3Citation {
  // A fixed-pattern text match, not a similarity score: the passage either says it or not.
  return {
    kind: 'chunk',
    chunkId: p.chunk.chunkId,
    score: 1,
    ...(p.chunk.locator ? { locator: p.chunk.locator } : {}),
  };
}

function quoted(p: Passage): string {
  const s = cleanReviewText(p.sentence);
  const q = s.length > QUOTE_MAX ? `${s.slice(0, QUOTE_MAX).trimEnd()}...` : s;
  return `${p.title}: "${q}"`;
}

export interface BoardPolicyInput {
  amountRequested?: number | null;
  applicationId: string;
  funderName: string | null;
}

export interface BoardPolicyResult {
  check: ReviewCheck;
  needsPerson: ReviewNeedsPerson | null;
}

const NEEDS_BOARD: ReviewNeedsPerson = {
  label: "Phil can't give board approval",
  reason:
    'A board vote is a decision for the board. Phil can draft the email to the board for you to send.',
};

/** The board policy row, from the docs the asker can see. Null docs: the read failed. */
export function boardPolicyCheck(
  docs: BoardPolicyDocs | null,
  input: BoardPolicyInput,
): BoardPolicyResult {
  const none = (reason: string): BoardPolicyResult => ({
    check: unknownCheck(BOARD_POLICY_CHECK_ID, LABEL, reason),
    needsPerson: null,
  });
  if (!docs) return none('The board policy could not be read right now.');
  if (!docs.files.some((f) => !RECORD_TITLE.test(f.title))) {
    return none('No board policy is uploaded that you can see.');
  }
  const policy = findPolicyPassage(docs);
  if (!policy)
    return none('No passage about board approval of grants was found in the board policy on file.');
  const threshold = parseMoney(policy.sentence);
  const inclusive = INCLUSIVE.test(policy.sentence);
  const amount = input.amountRequested ?? null;
  const policyCite = cite(policy);
  const amountCite: PhilV3Citation = {
    kind: 'grant_application',
    applicationId: input.applicationId,
    field: 'amount_requested',
  };
  const rule =
    threshold === null
      ? 'needs board approval for grants'
      : `needs board approval ${inclusive ? 'at or above' : 'above'} **${money(threshold)}**`;
  const withQuote = (lead: string) => `${lead} ${quoted(policy)}`;

  if (threshold !== null && amount === null) {
    const reason = withQuote(`The policy ${rule}. No requested amount is on file.`);
    return {
      check: { ...unknownCheck(BOARD_POLICY_CHECK_ID, LABEL, reason), citations: [policyCite] },
      needsPerson: null,
    };
  }
  if (
    threshold !== null &&
    amount !== null &&
    (inclusive ? amount < threshold : amount <= threshold)
  ) {
    const reason = withQuote(`**${money(amount)}** asked; the policy ${rule}.`);
    return {
      check: {
        id: BOARD_POLICY_CHECK_ID,
        label: 'Under the board approval threshold',
        status: 'pass',
        reason,
        citations: [policyCite, amountCite],
      },
      needsPerson: null,
    };
  }

  const record = findApprovalRecord(docs, input.funderName);
  const asked = amount !== null ? `**${money(amount)}** asked; ` : '';
  if (!record) {
    const reason = withQuote(
      `${asked}the policy ${rule}. No board approval for it was found on file.`,
    );
    return {
      check: {
        ...unknownCheck(BOARD_POLICY_CHECK_ID, 'Board approval is not on file', reason),
        citations: [policyCite],
      },
      needsPerson: NEEDS_BOARD,
    };
  }
  const recordCite = cite(record);
  const approved = parseMoney(record.sentence);
  const declined = RECORD_NO.test(record.sentence);
  const short = !declined && approved !== null && amount !== null && approved < amount;
  if (declined || short) {
    const what = declined
      ? 'the board record on file does not approve it'
      : `the board approved **${money(approved!)}**`;
    const reason = `${asked}${what}. ${quoted(record)}`;
    return {
      check: {
        id: BOARD_POLICY_CHECK_ID,
        label: 'Board approval does not cover this request',
        status: 'flag',
        reason,
        citations: [policyCite, recordCite, ...(amount !== null ? [amountCite] : [])],
      },
      needsPerson: NEEDS_BOARD,
    };
  }
  const reason = `The policy ${rule}. ${quoted(record)}`;
  return {
    check: {
      id: BOARD_POLICY_CHECK_ID,
      label: 'Board approval is on file',
      status: 'pass',
      reason,
      citations: [policyCite, recordCite],
    },
    needsPerson: null,
  };
}

/**
 * Add the board policy row (and its person item) to a built checks card. Called
 * once from `loadGrantReviewChecksCard`. A port without the read leaves the card
 * as it is; a thrown read is "could not be read", never a pass.
 */
export async function withBoardPolicyCheck(
  port: object,
  nonprofitId: string,
  row: { amountRequested?: number | null },
  facts: { applicationId: string; funderName: string | null },
  card: PhilV3Card | null,
): Promise<PhilV3Card | null> {
  const read = (port as GrantReviewPolicySource).loadBoardPolicyDocs;
  if (!card || typeof read !== 'function') return card;
  let docs: BoardPolicyDocs | null = null;
  try {
    docs = await read.call(port, nonprofitId);
  } catch {
    docs = null;
  }
  const result = boardPolicyCheck(docs, {
    amountRequested: row.amountRequested ?? null,
    applicationId: facts.applicationId,
    funderName: facts.funderName,
  });
  return appendBoardPolicyRow(card, result);
}

/** Append the row and person item inside the builder's bounds, then re-validate. */
export function appendBoardPolicyRow(card: PhilV3Card, result: BoardPolicyResult): PhilV3Card {
  const data = { ...(card.data ?? {}) };
  const checks = Array.isArray(data.checks) ? [...data.checks] : [];
  const row = normalizeReviewCheck(result.check);
  if (!row || checks.length >= REVIEW_CHECKS_MAX) return card;
  data.checks = [...checks, row];
  const people = Array.isArray(data.needsPerson) ? [...data.needsPerson] : [];
  const label = cleanReviewText(result.needsPerson?.label);
  if (label && people.length < REVIEW_NEEDS_PERSON_MAX) {
    const reason = cleanReviewText(result.needsPerson?.reason);
    data.needsPerson = [...people, { label, ...(reason ? { reason } : {}) }];
  }
  return validateCard({ ...card, data }) ?? card;
}
