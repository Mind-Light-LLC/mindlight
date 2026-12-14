/**
 * Auto-filing for uploads: decide which discipline and folder a file belongs in
 * from what we can actually observe about it, or refuse to decide.
 *
 * The founder told a customer that an uploaded file is categorized from its
 * context. This is that, with one rule held above coverage: **a low-confidence
 * guess lands in Unfiled, never in a plausible-looking wrong category.** A file
 * quietly filed under the wrong heading is worse than an unfiled one, because a
 * wrong drawer costs the user their trust in every other drawer. So the bar is
 * two explicit, testable numbers (`MIN_CONFIDENCE`, `MIN_MARGIN`) and anything
 * that clears neither is returned as `null` for the caller to file as Unfiled.
 *
 * Signals, in the order they carry weight:
 *   1. The file name. The human already labelled the file; that label is the
 *      single best signal we have and it costs nothing to read.
 *   2. Cheaply extracted text, for text-shaped files only (see `readCheapText`).
 *      Scored at `TEXT_SIGNAL_FACTOR` of a filename hit, because body text is
 *      noisier: a budget spreadsheet mentions donors, that does not make it a
 *      donor document.
 *   3. Mime type and extension. Used ONLY to refine the folder inside a
 *      discipline the words already won, and never to pick a discipline. A PDF
 *      is not evidence of anything; "scan001.pdf" must stay unfiled.
 *
 * There is no model call here. No cheap, wired classification endpoint exists in
 * this path, and inventing one would put an unbudgeted network round trip in
 * front of every upload and make filing fail when the key is unset. The rules
 * are deterministic, run locally, and cost nothing.
 *
 * Pure. No I/O, no React, no `any`.
 */

import {
  DEFAULT_FOLDER_ID,
  DISCIPLINE_FOLDERS,
  DISCIPLINES,
  classifyFolder,
  type Discipline,
  type DisciplineFolderPath,
} from '@lib/disciplines';
import { UPLOAD_LEXICON, type LexiconTerm } from './uploadLexicon';

/**
 * The winning discipline must reach this confidence, or the file is Unfiled.
 * 0.6 is roughly "one unambiguous phrase, or two soft corroborating words".
 */
export const MIN_CONFIDENCE = 0.6;

/**
 * ...and must lead the runner-up discipline by this much. Two readings that are
 * nearly as good as each other is not knowledge, it is a coin toss, and a coin
 * toss belongs in Unfiled. This is what sends a bare "Report.pdf" there.
 */
export const MIN_MARGIN = 0.2;

/** Body-text hits count for this fraction of the same word in the file name. */
export const TEXT_SIGNAL_FACTOR = 0.6;

export interface UploadSignals {
  fileName: string;
  mimeType?: string | null;
  /** Cheaply extracted body text, when the file was text-shaped. */
  text?: string | null;
}

export interface DisciplineScore {
  discipline: Discipline;
  confidence: number;
  /** The best folder any matched term implied, or null. */
  folder: string | null;
}

export interface UploadClassification {
  /** Where to file it, or null when nothing was conclusive: file as Unfiled. */
  path: DisciplineFolderPath | null;
  /** Confidence in the winner, 0..1. Present even when `path` is null. */
  confidence: number;
  /**
   * Every discipline the evidence touched, best first. Kept on the result on
   * purpose: donation data is donor data AND finance data, and a caller that
   * later wants to cross-link a file into a second discipline reads this rather
   * than re-deriving it from a tree that cannot express it.
   */
  ranked: DisciplineScore[];
  /** The terms that decided it, for an honest "why" line in the UI. */
  matchedTerms: string[];
  /** Why it is unfiled, when it is. */
  reason: 'filed' | 'no-evidence' | 'low-confidence' | 'ambiguous';
}

/**
 * Crude singular form, so "Grant Proposals" matches the term "grant proposal".
 * Deliberately conservative: it leaves "press", "analysis" and "status" alone,
 * because a lexicon that mangles real words is worse than one that misses a
 * plural. Every lexicon term is stored in this same singular form.
 */
function singularize(token: string): string {
  if (token.length > 4 && token.endsWith('ies')) return `${token.slice(0, -3)}y`;
  if (token.length > 3 && /[^sui]s$/.test(token)) return token.slice(0, -1);
  return token;
}

/** Lowercase, punctuation to spaces, extension dropped, tokens singularized. */
export function normalizeForMatch(value: string): string {
  return value
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(singularize)
    .join(' ');
}

/** Whole-word (or whole-phrase) containment against normalized text. */
function containsTerm(haystack: string, term: string): boolean {
  const padded = ` ${haystack} `;
  return padded.includes(` ${term} `);
}

/** Longest first, so a phrase suppresses the shorter terms nested inside it. */
const TERMS_BY_LENGTH: readonly LexiconTerm[] = [...UPLOAD_LEXICON].sort(
  (a, b) => b.term.length - a.term.length,
);

interface Accumulator {
  /** Probability-of-NOT-matching, multiplied down as evidence arrives. */
  miss: number;
  folder: string | null;
  folderWeight: number;
}

/** Probabilistic OR: two soft hits beat one, and nothing ever exceeds 1. */
function absorb(acc: Accumulator, weight: number, folder: string | null): void {
  acc.miss *= 1 - Math.max(0, Math.min(1, weight));
  if (folder && weight > acc.folderWeight) {
    acc.folder = folder;
    acc.folderWeight = weight;
  }
}

function scanInto(
  text: string,
  factor: number,
  acc: Map<Discipline, Accumulator>,
  matched: Set<string>,
): void {
  if (!text) return;
  let remaining = text;
  for (const entry of TERMS_BY_LENGTH) {
    if (!containsTerm(remaining, entry.term)) continue;
    // Consume the phrase so its constituent words cannot score a second time.
    remaining = ` ${remaining} `.split(` ${entry.term} `).join('  ').trim().replace(/\s+/g, ' ');
    matched.add(entry.term);
    for (const hit of entry.hits) {
      const bucket = acc.get(hit.discipline);
      if (bucket) absorb(bucket, hit.weight * factor, hit.folder);
    }
  }
}

/**
 * The full ranked evidence, best first. Exported because it is the non-tree
 * seam: the caller sees every discipline a file touched, not only the winner.
 */
export function scoreDisciplines(signals: UploadSignals): {
  ranked: DisciplineScore[];
  matchedTerms: string[];
} {
  const acc = new Map<Discipline, Accumulator>(
    DISCIPLINES.map((d) => [d, { miss: 1, folder: null, folderWeight: 0 }]),
  );
  const matched = new Set<string>();

  scanInto(normalizeForMatch(signals.fileName ?? ''), 1, acc, matched);
  if (signals.text) {
    scanInto(normalizeForMatch(signals.text), TEXT_SIGNAL_FACTOR, acc, matched);
  }

  const ranked = [...acc.entries()]
    .map(([discipline, bucket]) => ({
      discipline,
      confidence: Number((1 - bucket.miss).toFixed(4)),
      folder: bucket.folder,
    }))
    .filter((entry) => entry.confidence > 0)
    .sort((a, b) => b.confidence - a.confidence);

  return { ranked, matchedTerms: [...matched] };
}

/**
 * Refine the folder from the file shape, but only inside a discipline the words
 * already won. A spreadsheet filed under finances is a budget far more often
 * than it is anything else; a spreadsheet on its own means nothing at all.
 */
function refineFolder(
  discipline: Discipline,
  folder: string | null,
  mimeType: string | null | undefined,
): string | null {
  if (folder) return folder;
  const mime = (mimeType ?? '').toLowerCase();
  const isSheet = mime.includes('spreadsheet') || mime.includes('excel') || mime === 'text/csv';
  if (isSheet && discipline === 'finances') return 'budgets';
  if (isSheet && discipline === 'donors') return 'donor-relations';
  return null;
}

function folderExists(discipline: Discipline, folder: string): boolean {
  return DISCIPLINE_FOLDERS[discipline].some((f) => f.id === folder);
}

/**
 * File an upload, or decline to. Returns `path: null` whenever the evidence is
 * absent, thin, or split, which the caller stores as Unfiled.
 */
export function classifyUpload(signals: UploadSignals): UploadClassification {
  const { ranked, matchedTerms } = scoreDisciplines(signals);
  const top = ranked[0];
  const runnerUp = ranked[1];

  if (!top) {
    return { path: null, confidence: 0, ranked, matchedTerms, reason: 'no-evidence' };
  }
  if (top.confidence < MIN_CONFIDENCE) {
    return {
      path: null,
      confidence: top.confidence,
      ranked,
      matchedTerms,
      reason: 'low-confidence',
    };
  }
  if (runnerUp && top.confidence - runnerUp.confidence < MIN_MARGIN) {
    return { path: null, confidence: top.confidence, ranked, matchedTerms, reason: 'ambiguous' };
  }

  const refined = refineFolder(top.discipline, top.folder, signals.mimeType);
  const folder = refined && folderExists(top.discipline, refined) ? refined : DEFAULT_FOLDER_ID;
  const path = classifyFolder({ explicit: top.discipline, explicitFolder: folder });

  return {
    path,
    confidence: top.confidence,
    ranked,
    matchedTerms,
    reason: path ? 'filed' : 'no-evidence',
  };
}

/** One honest sentence about what the classifier did, for the upload dialog. */
export function explainClassification(result: UploadClassification): string {
  if (result.reason === 'no-evidence') {
    return 'Nothing in this file names a discipline, so it will go to Unfiled rather than be filed on a guess.';
  }
  if (result.reason === 'low-confidence') {
    return 'The signal here is too thin to be sure, so it will go to Unfiled rather than be filed on a guess.';
  }
  if (result.reason === 'ambiguous') {
    const names = result.ranked
      .slice(0, 2)
      .map((entry) => entry.discipline)
      .join(' or ');
    return `This reads as ${names}, and a tie is not an answer, so it will go to Unfiled.`;
  }
  const why = result.matchedTerms.slice(0, 3).join(', ');
  return why ? `Matched on ${why}.` : 'Filed from the file name.';
}
