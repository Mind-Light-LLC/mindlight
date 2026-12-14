/**
 * Case builder (`case`): the state of the campaign's case document. The record keeps one
 * saved draft per campaign (`campaigns.document_content`: its words and when it was saved).
 * It keeps no draft number and no sign-off, so the face never says "Draft 3" or names
 * someone it is waiting on: it says sign-off is not tracked. The sections the Case Builder
 * tab draws today are sample copy, not the record, and no part of this face. Pure.
 */
import type { FigureModel, StencilView } from '@features/widgets';
import type { CampaignsPageData } from '../data/campaignsPageData';
import { SUMMARY_LINE, campaignNotReady, countText, plural, type FaceModel } from './faceModel';

export const SIGN_OFF_MISSING = 'Sign-off is not tracked yet, so nobody is shown as waiting.';

export interface CaseReady {
  campaignId: string;
  name: string;
  /** The one draft the record keeps. It carries no number. */
  title: 'Draft';
  /** How long the saved draft is. */
  words: number;
  wordsLine: string;
  /** "Saved Nov 10, 2026." Null when the record holds no time it can read. */
  savedLine: string | null;
  /** Who it is waiting on. Always null until the record tracks sign-off. */
  waitingOn: string | null;
  waitingLine: string;
}

export type CaseFace = FaceModel<CaseReady>;
export type CaseInput = Pick<CampaignsPageData, 'campaign' | 'reads'>;

/** A saved time as a plain date, in UTC so every reader sees the same day. */
function savedLineOf(savedAt: string | null): string | null {
  const time = savedAt ? Date.parse(savedAt) : Number.NaN;
  if (Number.isNaN(time)) return null;
  const date = new Date(time).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `Saved ${date}.`;
}

/** The Case builder face: the saved draft, its length and date, and no invented sign-off. */
export function caseFace(input: CaseInput): CaseFace {
  const notReady = campaignNotReady(input);
  if (notReady || !input.campaign) return notReady ?? { state: 'loading' };
  const { campaign } = input;
  if (!campaign.document) {
    return { state: 'empty', sentence: `No case document started for ${campaign.name} yet.` };
  }
  const { words, savedAt } = campaign.document;
  return {
    state: 'ready',
    campaignId: campaign.id,
    name: campaign.name,
    title: 'Draft',
    words,
    wordsLine: plural(words, 'word', 'words'),
    savedLine: savedLineOf(savedAt),
    waitingOn: null,
    waitingLine: SIGN_OFF_MISSING,
  };
}

/** Maps a `CaseFace` onto `FigureModel`, honoring `summary` visibility without inventing sign-off. */
export function caseFigureModel(face: CaseFace, view: StencilView): FigureModel {
  if (face.state !== 'ready') {
    return {
      value: { display: '0', unit: 'words', zero: true },
      status: { label: 'Draft', tone: 'quiet' },
      line: SIGN_OFF_MISSING,
      action: { label: 'Write case' },
    };
  }
  const savedPart = face.savedLine ? `${face.savedLine} ` : '';
  return {
    value: {
      display: countText(face.words),
      unit: face.words === 1 ? 'word' : 'words',
      zero: face.words === 0,
    },
    status: { label: face.title, tone: 'quiet' },
    line:
      view.visibility === 'summary'
        ? `${savedPart}${SUMMARY_LINE}`
        : `${savedPart}${face.waitingLine}`,
    action: { label: 'Write case' },
  };
}
