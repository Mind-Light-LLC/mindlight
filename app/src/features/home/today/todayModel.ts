import {
  canConnectGivingRail,
  UNITED_STATES_FACTS,
  type JurisdictionFacts,
} from '@lib/jurisdictionFacts';

/**
 * The Today briefing's read model: everything the view needs, computed once by
 * `HomeView` from the shared data hooks (`useTrailModel`, `useCampaigns`).
 * Pure data in, so the Today components stay presentational and testable.
 *
 * THE MODEL RETURNS KEYS, NOT SENTENCES. Every user-facing string on Home used to
 * live in this file as English prose, which made the whole briefing untranslatable:
 * the strings were never keyed, so no locale could reach them. The model now
 * decides WHICH copy applies and the view translates it, which keeps this module
 * pure (no i18n instance, no React) and keeps the copy in one reviewable place
 * (`src/i18n/resources/<locale>/home.json`).
 */

/** Interpolation values every Today key may receive. */
export interface TodayFactsModel {
  programCount: number;
  totalProgramCount?: number;
  campaignCount?: number;
  openGrantsCount: number;
  draftGrantsCount: number;
  donationsConnected: boolean;
  /** Completed donations total, formatted for display (e.g. "$1,240"). */
  donationsTotalLabel?: string | null;
  donationsTotalDollars?: number;
  giftsThisWeekCount?: number;
  obligationsDue30dCount?: number;
  /**
   * The organization's jurisdiction, required rather than optional on purpose.
   *
   * Counts alone cannot tell you whether a suggested action can complete. Two of
   * the actions below are dead ends outside the United States: a grant scan has
   * no source to query, and a connect step has no rail behind it. Making this a
   * required field is what stops a US default from hardening back into an
   * assumption, which is the whole failure mode the jurisdiction registry exists
   * to end. `UNITED_STATES_FACTS` is the explicit US value.
   */
  jurisdiction?: JurisdictionFacts;
}

export type TodayFacts = TodayFactsModel;

/**
 * How the lede opens. `setup` is a workspace with nothing in it yet, where
 * reciting zeros reads as failure; `attention` is work waiting on the viewer,
 * where "all caught up" would contradict the banner directly below it.
 */
export type TodayLedeMode = 'setup' | 'attention' | 'caughtUp';

/** Which `figure.*` key family a lede figure translates through. */
export type TodayFigureKey = 'programs' | 'campaigns' | 'grants';

/**
 * One tappable figure inside the lede sentence.
 *
 * Carries a key family plus a count rather than a pre-built noun and predicate.
 * The view renders `figure.<key>` inside the button and `figure.<key>Predicate`
 * after it, both pluralized by i18next.
 *
 * KNOWN LIMITATION, worth stating because it is a real constraint and not an
 * oversight: splitting the phrase across two keys assumes the noun precedes its
 * predicate. That holds for English, Spanish and Arabic, our three locales. A
 * verb-initial language would need the whole clause in one key with the button
 * expressed as a `<Trans>` component.
 */
export interface TodayLedeFigure {
  count: number;
  key: TodayFigureKey;
  tabId: string;
}

/** True when the workspace has no programs, campaigns, or grants of any kind. */
export function isWorkspaceUnstarted(facts: TodayFactsModel): boolean {
  return (
    facts.programCount === 0 &&
    (facts.campaignCount ?? 0) === 0 &&
    facts.openGrantsCount === 0 &&
    facts.draftGrantsCount === 0
  );
}

export function ledeModeFor(facts: TodayFactsModel, attentionCount: number): TodayLedeMode {
  if (attentionCount > 0) return 'attention';
  if (isWorkspaceUnstarted(facts)) return 'setup';
  return 'caughtUp';
}

/**
 * The figures the lede sentence recites. Only non-zero counts make it in: a
 * count of zero is real information, but as prose it reads as a broken promise
 * rather than a fact, and the facts row below already carries every number.
 */
export function ledeFiguresFor(facts: TodayFactsModel): TodayLedeFigure[] {
  const figures: TodayLedeFigure[] = [];
  if (facts.programCount > 0) {
    figures.push({ count: facts.programCount, key: 'programs', tabId: 'programs' });
  }
  if ((facts.campaignCount ?? 0) > 0) {
    figures.push({ count: facts.campaignCount ?? 0, key: 'campaigns', tabId: 'campaigns' });
  }
  if (facts.openGrantsCount > 0) {
    figures.push({ count: facts.openGrantsCount, key: 'grants', tabId: 'grants' });
  }
  return figures;
}

export function countGiftsThisWeek(
  donations: ReadonlyArray<{
    status?: string | null;
    received_date?: string | null;
    created_at?: string | null;
  }>,
  now: Date = new Date(),
): number {
  const nowMs = now.getTime();
  const cutoffMs = nowMs - 7 * 86_400_000;
  return donations.filter((row) => {
    if ((row.status ?? 'completed').trim().toLowerCase() !== 'completed') return false;
    const ms = Date.parse(row.received_date ?? row.created_at ?? '');
    return Number.isFinite(ms) && ms >= cutoffMs && ms <= nowMs + 86_400_000;
  }).length;
}

export function countObligationsDueIn30Days(
  deadlines: ReadonlyArray<{ dueAt: string | null }>,
  now: Date = new Date(),
): number {
  const nowMs = now.getTime();
  const startMs = nowMs - (nowMs % 86_400_000);
  const endMs = nowMs + 30 * 86_400_000;
  return deadlines.filter((d) => {
    const ms = Date.parse(d.dueAt ?? '');
    return Number.isFinite(ms) && ms >= startMs && ms <= endMs;
  }).length;
}

export function askedByTextChipFor(record: {
  channel?: unknown;
  origin?: unknown;
  askedByText?: unknown;
  description?: string | null;
  createdAt?: string | null;
}): string | null {
  const ch =
    `${typeof record.channel === 'string' ? record.channel : ''} ${typeof record.origin === 'string' ? record.origin : ''}`.toLowerCase();
  const fromText =
    record.askedByText === true ||
    /imessage|sms/.test(ch) ||
    /asked by text|phil on imessage|from your iphone/i.test(record.description ?? '');
  if (!fromText) return null;
  const d = record.createdAt ? new Date(record.createdAt) : null;
  const time =
    d && !Number.isNaN(d.getTime())
      ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
      : null;
  return time ? `Asked by text, ${time}` : 'Asked by text';
}

/** Which `nextAction.*` key family the briefing leads with. */
export type TodayNextActionId =
  | 'needsYou'
  | 'drafts'
  | 'firstProgram'
  | 'findGrant'
  | 'addGrantNoSource'
  | 'connectDonations'
  | 'keepMoving';

/** The one suggested action the briefing leads with, as keys plus parameters. */
export interface TodayNextActionModel {
  /** Key family under `nextAction.` in the home namespace. */
  id: TodayNextActionId;
  /** Interpolation count for the pluralized title or body. Null when unused. */
  count: number | null;
  /**
   * Scene-dependent kicker key under `kicker.`, used instead of
   * `nextAction.<id>.kicker`. Null when the action owns a fixed kicker.
   */
  sceneKickerKey: 'firstMove' | 'beforeYouGo' | null;
  /** 'tab:<id>' navigates; 'phil' opens the island sheet; 'inbox' scrolls to approvals. */
  primaryTarget: string;
  secondaryTarget?: string;
  hasFootnote: boolean;
}

/**
 * Pick the single next action from real workspace state, in priority order:
 * approvals waiting > drafts to finish > no programs yet > no open grants (have
 * Phil scan) > donations not connected > review the open pipeline.
 *
 * Two of those steps are gated on the organization's jurisdiction rather than on
 * its counts, because a count of zero does not tell you whether the fix is
 * reachable: the grant step depends on a source registry that covers the org's
 * country, and the donations step depends on a giving rail we actually operate
 * there. Both fail closed, so an unrecognized country is never offered a step
 * that cannot complete.
 */
export function nextActionFor(
  facts: TodayFactsModel,
  attentionCount: number,
  scene: 'morning' | 'evening',
): TodayNextActionModel {
  const sceneKicker = scene === 'evening' ? 'beforeYouGo' : 'firstMove';

  if (attentionCount > 0) {
    return {
      id: 'needsYou',
      count: attentionCount,
      sceneKickerKey: null,
      primaryTarget: 'inbox',
      hasFootnote: true,
    };
  }
  if (facts.draftGrantsCount > 0) {
    return {
      id: 'drafts',
      count: facts.draftGrantsCount,
      sceneKickerKey: null,
      primaryTarget: 'tab:grants',
      secondaryTarget: 'phil',
      hasFootnote: false,
    };
  }
  // Programs come before grants on purpose: a funder match is only as good as
  // the work it is matched against, and Phil will not draft against an empty
  // profile, so sending someone to a grant scan first is a dead end.
  if (facts.programCount === 0) {
    return {
      id: 'firstProgram',
      count: null,
      sceneKickerKey: sceneKicker,
      primaryTarget: 'tab:programs',
      secondaryTarget: 'phil',
      hasFootnote: true,
    };
  }
  const jurisdiction = facts.jurisdiction ?? UNITED_STATES_FACTS;
  if (facts.openGrantsCount === 0) {
    // A scan can only return what the source registry covers, and every source
    // in it is a US federal or state portal. Offering "Ask Phil to scan" to an
    // organization outside that coverage sends them to a guaranteed empty
    // result, so the action becomes the one that does work: bring the
    // solicitation you already have, which the grants tab accepts as an upload.
    if (!jurisdiction.grantSourcesWired) {
      return {
        id: 'addGrantNoSource',
        count: facts.programCount,
        sceneKickerKey: sceneKicker,
        primaryTarget: 'tab:grants',
        secondaryTarget: 'phil',
        hasFootnote: true,
      };
    }
    return {
      id: 'findGrant',
      count: facts.programCount,
      sceneKickerKey: sceneKicker,
      primaryTarget: 'phil',
      secondaryTarget: 'tab:grants',
      hasFootnote: true,
    };
  }
  // Only a rail we operate has a self-serve connect step. Where the rail is held
  // there is nothing behind the button, and where it is delegated to a local
  // partner the gift and its statutory receipt are the partner's, not ours. In
  // both cases the honest move is to say nothing here and fall through to the
  // pipeline, rather than offer a step that cannot be taken.
  if (!facts.donationsConnected && canConnectGivingRail(jurisdiction.givingRail)) {
    return {
      id: 'connectDonations',
      count: null,
      sceneKickerKey: null,
      primaryTarget: 'tab:financials',
      hasFootnote: false,
    };
  }
  return {
    id: 'keepMoving',
    count: facts.openGrantsCount,
    sceneKickerKey: null,
    primaryTarget: 'tab:grants',
    secondaryTarget: 'phil',
    hasFootnote: false,
  };
}

export function primaryNextActionTarget(
  facts: TodayFactsModel,
  attentionCount: number,
  scene: 'morning' | 'evening' = 'morning',
): string {
  return nextActionFor(facts, attentionCount, scene).primaryTarget;
}
