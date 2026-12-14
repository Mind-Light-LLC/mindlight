import { api } from '../client';

/**
 * Data module for donor automation rules (`donor_automation_rules`).
 *
 * A rule is a stored "when X, do Y" intention the donors workspace evaluates
 * IN THE BROWSER when a human opens Outreach > Automations. There is no
 * scheduler: no pg_cron job, no trigger, no edge function reads this table.
 * `last_evaluated_at` records when a browser last CHECKED a rule, which is not
 * a claim that anything ran, matched, or sent.
 *
 * NOTHING HERE PERFORMS A RULE'S ACTION. This module reads and writes rule rows
 * only. The two actions a rule can take both go through
 * `assistantActions.execute` (`member-task-assign` and `stewardship-send`), so
 * they inherit the capability gate, the approval draft, and the audit entry that
 * every other write in the product gets. A rule can never reach a donor on its
 * own.
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership, via `_internal.is_member_of_tenant`). There is NO service-role
 * path here. Nothing in this module reads tier, payment, or partnership signals.
 */

/**
 * Interim row type for `donor_automation_rules`. The table is added by the
 * migration in this slice but is not applied to the linked project yet, so it is
 * absent from the generated `Database` type. Once the migration is applied and
 * `npm run types:supabase` regenerates, replace this with
 * `Database['public']['Tables']['donor_automation_rules']['Row']`.
 *
 * TODO: npm run types:supabase (then swap this local type for the generated Row)
 */

/** The closed trigger vocabulary. Pinned in the DB by a CHECK constraint. */
export type DonorAutomationTriggerKind =
  'first_gift' | 'gift_at_or_above' | 'gone_quiet' | 'gift_anniversary';

/** The closed action vocabulary. Pinned in the DB by a CHECK constraint. */
export type DonorAutomationActionKind = 'create_task' | 'draft_thank_you';

export interface DonorAutomationRule {
  id: string;
  nonprofit_id: string;
  name: string;
  trigger_kind: DonorAutomationTriggerKind;
  /** Thresholds for the trigger. Shape owned by the client rule builder. */
  trigger_config: Record<string, unknown>;
  action_kind: DonorAutomationActionKind;
  action_config: Record<string, unknown>;
  is_active: boolean;
  /** When a browser last checked this rule. Null means never checked. */
  last_evaluated_at: string | null;
  /** Opaque "<donor key>::<discriminator>" strings already acted on. */
  fired_keys: string[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateDonorAutomationRuleInput {
  nonprofit_id: string;
  name: string;
  trigger_kind: DonorAutomationTriggerKind;
  trigger_config: Record<string, unknown>;
  action_kind: DonorAutomationActionKind;
  action_config: Record<string, unknown>;
}

export interface DonorAutomationRulesResult {
  data: DonorAutomationRule[];
  error: { message: string } | null;
}

export interface DonorAutomationRuleResult {
  data: DonorAutomationRule | null;
  error: { message: string } | null;
}

/**
 * The fired-key ledger is bounded. A rule that has matched thousands of donors
 * over years would otherwise grow an unbounded jsonb array on a row rewritten on
 * every workspace open. The oldest keys fall off first, which means a donor who
 * matched long enough ago can match again; that is the honest trade and it is
 * stated in the UI rather than hidden here.
 */
export const MAX_FIRED_KEYS = 500;

type ErrorShape = { message: string } | null;

/**
 * Structurally-typed view of the supabase query builder for the not-yet-typed
 * table. Localized casts only (no `any`); remove when the generated type lands.
 */
interface RuleSelect extends PromiseLike<{ data: unknown; error: ErrorShape }> {
  eq(column: string, value: string): RuleSelect;
  is(column: string, value: null): RuleSelect;
  order(column: string, options: { ascending: boolean }): RuleSelect;
}
interface RuleSingle {
  single(): PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface RuleReturning {
  select(columns: string): RuleSingle;
}
interface RuleUpdateFilter {
  eq(column: string, value: string): RuleReturning;
}
interface RuleTable {
  select(columns: string): RuleSelect;
  insert(values: Record<string, unknown>): RuleReturning;
  update(values: Record<string, unknown>): RuleUpdateFilter;
}
interface RulesClient {
  from(table: string): RuleTable;
}

const TABLE = 'donor_automation_rules';

const RULE_COLUMNS =
  'id, nonprofit_id, name, trigger_kind, trigger_config, action_kind, action_config, is_active, last_evaluated_at, fired_keys, created_by, created_at, updated_at';

/** Coerce the jsonb array into the string list the evaluator expects. */
function asFiredKeys(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((k): k is string => typeof k === 'string') : [];
}

function asRow(data: unknown): DonorAutomationRule | null {
  if (!data || typeof data !== 'object') return null;
  const row = data as DonorAutomationRule;
  return { ...row, fired_keys: asFiredKeys(row.fired_keys) };
}

function asRows(data: unknown): DonorAutomationRule[] {
  if (!Array.isArray(data)) return [];
  return data.map(asRow).filter((r): r is DonorAutomationRule => r !== null);
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

function client(): RulesClient {
  return api.supabase as unknown as RulesClient;
}

/**
 * Every live rule for one org, newest first (read under RLS, org-membership
 * scoped). Soft-deleted rows are excluded. Empty when signed out.
 */
export async function listDonorAutomationRules(
  nonprofitId: string,
): Promise<DonorAutomationRulesResult> {
  const userId = await currentUserId();
  if (!userId || !nonprofitId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(RULE_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });
  return { data: asRows(res.data), error: res.error };
}

/**
 * Create one rule under the user session. `created_by` is the current
 * `auth.uid()` and `tenant_id` is written equal to `nonprofit_id`, which is the
 * convention `pledges` and `pledge_installments` already follow (the column is
 * NOT NULL with no default).
 */
export async function createDonorAutomationRule(
  input: CreateDonorAutomationRuleInput,
): Promise<DonorAutomationRuleResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  if (!input.nonprofit_id || !input.name.trim()) {
    return { data: null, error: { message: 'Missing nonprofit id or name' } };
  }
  const res = await client()
    .from(TABLE)
    .insert({
      nonprofit_id: input.nonprofit_id,
      tenant_id: input.nonprofit_id,
      name: input.name.trim(),
      trigger_kind: input.trigger_kind,
      trigger_config: input.trigger_config ?? {},
      action_kind: input.action_kind,
      action_config: input.action_config ?? {},
      created_by: userId,
    })
    .select(RULE_COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

/** Turn a rule on or off. An inactive rule is stored but never evaluated. */
export async function setDonorAutomationRuleActive(
  id: string,
  isActive: boolean,
): Promise<DonorAutomationRuleResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { data: null, error: { message: 'Not signed in' } };
  const res = await client()
    .from(TABLE)
    .update({ is_active: isActive })
    .eq('id', id)
    .select(RULE_COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

/**
 * Record one evaluation pass: when the browser checked the rule, and the keys it
 * has now acted on. The key list is trimmed to the most recent MAX_FIRED_KEYS.
 * This is the ONLY write the evaluator makes to a rule row.
 */
export async function recordDonorAutomationEvaluation(
  id: string,
  evaluatedAt: string,
  firedKeys: readonly string[],
): Promise<DonorAutomationRuleResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { data: null, error: { message: 'Not signed in' } };
  const trimmed = firedKeys.slice(-MAX_FIRED_KEYS);
  const res = await client()
    .from(TABLE)
    .update({ last_evaluated_at: evaluatedAt, fired_keys: trimmed })
    .eq('id', id)
    .select(RULE_COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

/**
 * Retire a rule. This is a SOFT delete: the row keeps its history so an org can
 * still account for what it once automated, and every read filters it out.
 */
export async function deleteDonorAutomationRule(
  id: string,
): Promise<{ error: { message: string } | null }> {
  const userId = await currentUserId();
  if (!userId || !id) return { error: { message: 'Not signed in' } };
  const res = await client()
    .from(TABLE)
    .update({ deleted_at: new Date().toISOString(), is_active: false })
    .eq('id', id)
    .select('id')
    .single();
  return { error: res.error };
}

export const donorAutomationsApi = {
  list: listDonorAutomationRules,
  create: createDonorAutomationRule,
  setActive: setDonorAutomationRuleActive,
  recordEvaluation: recordDonorAutomationEvaluation,
  remove: deleteDonorAutomationRule,
};
