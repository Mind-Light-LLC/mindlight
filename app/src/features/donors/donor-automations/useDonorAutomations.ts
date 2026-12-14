/**
 * Data + evaluation spine for Outreach > Automations.
 *
 * THE HONEST DESCRIPTION OF WHAT THIS DOES, which is also what the UI says:
 * there is no scheduler. This hook checks the org's rules once, in this browser,
 * when the tab mounts. `last_evaluated_at` on each rule row records that check
 * and nothing else. Between visits, nothing happens.
 *
 * Two guards keep a browser-side evaluator from being a firehose:
 *
 *   1. A NEW RULE STARTS FROM NOW. The first pass over a rule that has never
 *      been checked (`last_evaluated_at === null`) is a SEED: every donor who
 *      already matches is recorded as fired and NONE is acted on. Otherwise a
 *      "$500 or more" rule created today would work through years of back
 *      catalog one visit at a time, which is nobody's reading of that rule.
 *
 *   2. AT MOST `MAX_ACTIONS_PER_CHECK` NEW DONORS PER RULE PER CHECK. If eight
 *      donors newly match, five are acted on now and the rest on the next visit.
 *      The number is stated in the UI rather than left as a surprise.
 *
 * A rule that fails to act (no email, Phil abstained, the role cannot post a
 * task) records NO fired key, so the same donor is tried again next time. The
 * failure text is surfaced on the rule row verbatim.
 *
 * ── TWO THINGS THIS HOOK REFUSES TO DO, and why ─────────────────────────────
 *
 * IT NEVER CHECKS AN EMPTY DONOR SET. `donations` arrives from the dashboard
 * fetch, which starts as `[]` and fills asynchronously, and the rules read is a
 * single select that regularly resolves first. Checking then would stamp
 * "Checked just now" onto a pass that evaluated nothing, and would seed a brand
 * new rule as having seen nobody, so the next visit would work the entire back
 * catalog. The check therefore waits for donor rows and re-arms when they land.
 * A rule cannot match without gifts anyway, so nothing is lost by waiting.
 *
 * IT ONLY EVALUATES ON THE WORKSPACE MOUNT. `DonorsView` has two mount sites and
 * the Financials embed passes a receipts-scoped donation set that is deliberately
 * NOT the org's whole history. Acting on a partial set would post real tasks and
 * burn fired keys for the wrong reasons, so the embed passes `evaluate: false`
 * and the surface says so.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createDonorAutomationRule,
  deleteDonorAutomationRule,
  listDonorAutomationRules,
  recordDonorAutomationEvaluation,
  setDonorAutomationRuleActive,
  type CreateDonorAutomationRuleInput,
  type DonorAutomationRule,
} from '@api';
import { computeOrgCadenceDays } from '@lib/algorithms/donorReadiness';
import { useAuthSession } from '@contexts/AuthContext';
import { runAutomationAction, type AutomationActionOutcome } from './automationActions';
import {
  aggregateAutomationDonors,
  matchRule,
  newMatches,
  type AutomationMatch,
  type MatchContext,
} from './automationModel';

/** How many newly matched donors one rule may act on in a single check. */
export const MAX_ACTIONS_PER_CHECK = 5;

export interface RuleCheckReport {
  /** One line per attempted action in THIS browser session. */
  outcomes: AutomationActionOutcome[];
  /** Newly matched donors this check could not reach yet (the overflow). */
  deferred: number;
  /** True when this pass only recorded who already matched, acting on nobody. */
  seeded: boolean;
}

export interface UseDonorAutomationsOptions {
  /**
   * False on a mount whose `donations` are not the org's whole giving history
   * (the Financials embed). Rules are then listed but never checked, because a
   * partial set produces wrong matches and real writes.
   */
  evaluate?: boolean;
}

export function useDonorAutomations(
  nonprofitId: string | undefined,
  donations: unknown[],
  options: UseDonorAutomationsOptions = {},
) {
  const evaluate = options.evaluate !== false;
  const { user } = useAuthSession();
  const viewerProfileId = typeof user?.id === 'string' ? user.id : null;

  const [rules, setRules] = useState<DonorAutomationRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [reports, setReports] = useState<Record<string, RuleCheckReport>>({});
  const checkedRef = useRef(false);

  const donors = useMemo(() => aggregateAutomationDonors(donations ?? []), [donations]);
  /** Gift rows have arrived. Nothing may be checked or seeded before this. */
  const hasDonors = donors.length > 0;

  const orgCadenceDays = useMemo(
    () =>
      computeOrgCadenceDays(
        donors.map((d) => ({
          giftCount: d.giftCount,
          firstGift: d.firstGiftDate,
          lastGift: d.lastGiftDate,
        })),
      ),
    [donors],
  );

  const buildContext = useCallback(
    (): MatchContext => ({ now: new Date(), orgCadenceDays }),
    [orgCadenceDays],
  );

  // ── Load ────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId) {
      setLoading(false);
      return undefined;
    }
    (async () => {
      const { data, error: readError } = await listDonorAutomationRules(nonprofitId);
      if (cancelled) return;
      if (readError) setError(readError.message);
      setRules(data);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  // ── Check (the whole "automation", stated plainly) ───────────────────
  const checkRules = useCallback(
    async (current: DonorAutomationRule[]) => {
      // No org, or no gift rows yet: there is nothing to check, and stamping
      // last_evaluated_at here would claim a check that read nothing.
      if (!nonprofitId || donors.length === 0) return;
      const active = current.filter((r) => r.is_active);
      if (active.length === 0) return;
      setChecking(true);
      const ctx = buildContext();
      const stamp = ctx.now.toISOString();
      const actionCtx = { nonprofitId, viewerProfileId };

      for (const rule of active) {
        // Never checked before: this pass records who already matches and acts
        // on nobody, which is what "starts from now" means in practice.
        const seeding = rule.last_evaluated_at === null;
        const pending = newMatches(rule, donors, ctx);
        const batch = seeding ? [] : pending.slice(0, MAX_ACTIONS_PER_CHECK);
        const fired = seeding
          ? [...rule.fired_keys, ...pending.map((m) => m.firedKey)]
          : [...rule.fired_keys];
        const outcomes: AutomationActionOutcome[] = [];
        for (const match of batch) {
          const outcome = await runAutomationAction(rule, match, actionCtx);
          outcomes.push(outcome);
          if (outcome.ok) fired.push(match.firedKey);
        }
        const { data: saved, error: writeError } = await recordDonorAutomationEvaluation(
          rule.id,
          stamp,
          fired,
        );
        // The ledger write failing AFTER an action ran is the one case that can
        // duplicate a task or a draft, so it is stated rather than swallowed.
        if (writeError) {
          setError(
            outcomes.some((o) => o.ok)
              ? `"${rule.name}" acted, but its record of what it acted on could not be saved (${writeError.message}). Those donors may be acted on again on the next check.`
              : `"${rule.name}" could not record its check: ${writeError.message}`,
          );
        }
        setRules((prev) => prev.map((r) => (r.id === rule.id ? (saved ?? r) : r)));
        setReports((prev) => ({
          ...prev,
          [rule.id]: {
            outcomes,
            deferred: seeding ? 0 : pending.length - batch.length,
            seeded: seeding,
          },
        }));
      }
      setChecking(false);
    },
    [buildContext, donors, nonprofitId, viewerProfileId],
  );

  // One check per mount, and not before the gift rows have arrived. `hasDonors`
  // is in the deps so the pass re-arms once the dashboard fetch lands; the
  // `checkedRef` guard is what keeps it to a single run after that, because
  // re-running on every refetch would act on the same donor twice in one visit.
  useEffect(() => {
    if (!evaluate || loading || checkedRef.current || rules.length === 0 || !hasDonors) return;
    checkedRef.current = true;
    void checkRules(rules);
    // `checkRules` and `rules` are deliberately absent: depending on them would
    // re-arm the pass on every donations refetch. checkedRef makes it one-shot.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see note above
  }, [loading, hasDonors, evaluate]);

  // ── Current matches per rule, for the row's "what it matched" line ───
  const matchesByRule = useMemo(() => {
    const ctx = buildContext();
    const out: Record<string, AutomationMatch[]> = {};
    for (const rule of rules) out[rule.id] = matchRule(rule, donors, ctx);
    return out;
  }, [rules, donors, buildContext]);

  // ── Mutations ───────────────────────────────────────────────────────
  const createRule = useCallback(
    async (input: CreateDonorAutomationRuleInput) => {
      const { data, error: writeError } = await createDonorAutomationRule(input);
      if (writeError || !data) {
        setError(writeError?.message ?? 'Could not save the rule.');
        return null;
      }
      // Start from now: everyone who already matches is marked seen, never acted
      // on, so the rule only touches what happens from here. Seeding needs the
      // gift history, and it needs the write to actually land. In either failure
      // the row keeps `last_evaluated_at = null`, which is precisely what makes
      // the first real check seed it instead of acting on the back catalog.
      if (donors.length === 0) {
        setRules((prev) => [data, ...prev]);
        setError('');
        return { rule: data, alreadySeen: 0, seeded: false };
      }
      const alreadyMatching = matchRule(data, donors, buildContext()).map((m) => m.firedKey);
      const { data: seeded, error: seedError } = await recordDonorAutomationEvaluation(
        data.id,
        new Date().toISOString(),
        alreadyMatching,
      );
      if (seedError || !seeded) {
        setError(
          seedError?.message ??
            'Saved the rule, but could not record who already matches. It will be recorded on the first check.',
        );
        setRules((prev) => [data, ...prev]);
        return { rule: data, alreadySeen: 0, seeded: false };
      }
      setRules((prev) => [seeded, ...prev]);
      setError('');
      return { rule: seeded, alreadySeen: alreadyMatching.length, seeded: true };
    },
    [buildContext, donors],
  );

  const toggleRule = useCallback(async (rule: DonorAutomationRule) => {
    const { data, error: writeError } = await setDonorAutomationRuleActive(
      rule.id,
      !rule.is_active,
    );
    if (writeError || !data) {
      setError(writeError?.message ?? 'Could not update the rule.');
      return;
    }
    setRules((prev) => prev.map((r) => (r.id === rule.id ? data : r)));
  }, []);

  const removeRule = useCallback(async (rule: DonorAutomationRule) => {
    const { error: writeError } = await deleteDonorAutomationRule(rule.id);
    if (writeError) {
      setError(writeError.message);
      return;
    }
    setRules((prev) => prev.filter((r) => r.id !== rule.id));
  }, []);

  return {
    rules,
    loading,
    error,
    checking,
    /** False until the gift rows arrive; nothing is checked before then. */
    hasDonors,
    reports,
    matchesByRule,
    orgCadenceDays,
    donorCount: donors.length,
    createRule,
    toggleRule,
    removeRule,
  };
}
