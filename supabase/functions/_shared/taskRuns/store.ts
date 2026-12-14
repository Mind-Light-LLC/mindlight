/**
 * Task run store over a SERVICE-ROLE client (Edge / Deno runtime).
 *
 * Service role reads any org, so every caller resolves the org from the install
 * row (never from a request body or model output) and checks the acting
 * person's seat itself: the `task_run` handler through `runPhilHeadless`, and
 * `task-run-now` before it enqueues. The `phil_task_runner` role and its
 * minted-JWT path (20261008211931_widget_layout_store.sql) is the later,
 * narrower identity; it needs a JWT signing path no Edge function has yet.
 *
 * Tables: task_installs, task_templates, task_template_versions, task_runs
 * (20261005170612 + 20261008211931), phil_jobs (20261007040427). The event
 * watcher's Trail reads live in trailStore.ts. Schedule zones come from
 * phil_notify_prefs (20261012121554, scheduleTimezone.ts).
 * No `any`, no em dashes.
 */

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import {
  ENDED_WINDOW_DAYS,
  FUND_WINDOW_DAYS,
  GRANT_WINDOW_DAYS,
  MILESTONE_WINDOW_DAYS,
  reportDueDates,
} from './scanner.ts';
import { createScheduleTimezoneSource } from './scheduleTimezone.ts';
import { createTrailSource } from './trailStore.ts';
import {
  type EnqueueJobInput,
  type EnqueueResult,
  type InstallRow,
  type ScheduledInstall,
  type DueItem,
  type TaskEventSource,
  type TaskScanSource,
  type TaskTimezoneSource,
  type TaskRunInsert,
  type TaskRunStore,
  type TemplateRow,
  type TemplateVersionRow,
} from './types.ts';

const INSTALL_COLUMNS =
  'id, nonprofit_id, template_id, pinned_version, level, enabled, added_by, installed_by, schedule, retired_at, deleted_at';
const SCHEDULED_INSTALL_CAP = 200;

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function toInstall(raw: unknown): InstallRow | null {
  const r = record(raw);
  const id = str(r.id);
  const nonprofitId = str(r.nonprofit_id);
  const templateId = str(r.template_id);
  if (!id || !nonprofitId || !templateId) return null;
  return {
    id,
    nonprofit_id: nonprofitId,
    template_id: templateId,
    pinned_version: Number(r.pinned_version ?? 1),
    level: String(r.level ?? ''),
    enabled: r.enabled === true,
    added_by: str(r.added_by),
    installed_by: str(r.installed_by),
    schedule: str(r.schedule),
    retired_at: str(r.retired_at),
    deleted_at: str(r.deleted_at),
  };
}

function toTemplate(raw: unknown): TemplateRow | null {
  const r = record(raw);
  const id = str(r.id);
  const author = str(r.author_nonprofit_id);
  if (!id || !author) return null;
  return {
    id,
    author_nonprofit_id: author,
    kind: String(r.kind ?? 'task'),
    descriptor: r.descriptor ?? null,
    schedule: String(r.schedule ?? ''),
  };
}

function toVersion(raw: unknown): TemplateVersionRow | null {
  const r = record(raw);
  const instructions = str(r.instructions);
  if (!instructions) return null;
  const actions = Array.isArray(r.allowed_actions)
    ? r.allowed_actions.filter((a): a is string => typeof a === 'string')
    : [];
  return {
    instructions,
    allowed_actions: actions,
    size_units: Number(r.size_units ?? 1),
    schedule: String(r.schedule ?? ''),
  };
}

export function createTaskRunStore(
  db: SupabaseClient,
): TaskRunStore & TaskEventSource & TaskScanSource & TaskTimezoneSource {
  return {
    ...createScheduleTimezoneSource(db),
    ...createTrailSource(db),

    async loadInstall(installId) {
      const { data, error } = await db
        .from('task_installs')
        .select(INSTALL_COLUMNS)
        .eq('id', installId)
        .maybeSingle();
      if (error) throw new Error(`task_installs read failed: ${error.message}`);
      return data ? toInstall(data) : null;
    },

    async loadTemplate(templateId, version) {
      const [tpl, ver] = await Promise.all([
        db
          .from('task_templates')
          .select('id, author_nonprofit_id, kind, descriptor, schedule')
          .eq('id', templateId)
          .is('deleted_at', null)
          .maybeSingle(),
        db
          .from('task_template_versions')
          .select('instructions, allowed_actions, size_units, schedule')
          .eq('template_id', templateId)
          .eq('version', version)
          .maybeSingle(),
      ]);
      if (tpl.error) throw new Error(`task_templates read failed: ${tpl.error.message}`);
      if (ver.error) throw new Error(`task_template_versions read failed: ${ver.error.message}`);
      const template = toTemplate(tpl.data);
      const pinned = toVersion(ver.data);
      return template && pinned ? { template, version: pinned } : null;
    },

    async listScheduledInstalls(nonprofitId) {
      const { data, error } = await db
        .from('task_installs')
        .select(
          `${INSTALL_COLUMNS}, task_templates!inner(kind, descriptor, schedule, schedule_event)`,
        )
        .eq('nonprofit_id', nonprofitId)
        .eq('enabled', true)
        .is('retired_at', null)
        .is('deleted_at', null)
        .limit(SCHEDULED_INSTALL_CAP);
      if (error) throw new Error(`task_installs list failed: ${error.message}`);
      const out: ScheduledInstall[] = [];
      for (const raw of Array.isArray(data) ? data : []) {
        const install = toInstall(raw);
        const tpl = record(record(raw).task_templates);
        if (!install) continue;
        out.push({
          install,
          templateKind: String(tpl.kind ?? 'task'),
          descriptor: tpl.descriptor ?? null,
          templateSchedule: String(tpl.schedule ?? ''),
          templateScheduleEvent: str(tpl.schedule_event),
        });
      }
      return out;
    },

    async insertRun(row: TaskRunInsert) {
      const { data, error } = await db.from('task_runs').insert(row).select('id').single();
      if (error) throw new Error(`task_runs insert failed: ${error.message}`);
      return String(record(data).id ?? '');
    },

    async loadOrgPlan(nonprofitId) {
      const { data, error } = await db
        .from('nonprofits')
        .select('plan_type')
        .eq('id', nonprofitId)
        .maybeSingle();
      if (error) throw new Error(`nonprofits plan_type read failed: ${error.message}`);
      return str(record(data).plan_type) ?? 'free';
    },

    async monthlyCountedUnits(nonprofitId, monthStartIso) {
      const { data, error } = await db
        .from('task_runs')
        .select('units')
        .eq('nonprofit_id', nonprofitId)
        .eq('counted', true)
        .is('deleted_at', null)
        .gte('started_at', monthStartIso);
      if (error) throw new Error(`task_runs monthly units read failed: ${error.message}`);
      let total = 0;
      for (const row of Array.isArray(data) ? data : []) {
        const units = Number(record(row).units ?? 0);
        if (Number.isFinite(units) && units > 0) total += units;
      }
      return total;
    },

    async scanDue(nonprofitId, now) {
      const day = 24 * 60 * 60_000;
      const ahead = (days: number) => new Date(now.getTime() + days * day).toISOString();
      const nowIso = now.toISOString();
      const [funds, grants, milestones, events] = await Promise.all([
        db
          .from('nonprofit_funds')
          .select('id, expires_at, balance, restriction_type')
          .eq('nonprofit_id', nonprofitId)
          .eq('status', 'active')
          .gte('expires_at', nowIso)
          .lte('expires_at', ahead(FUND_WINDOW_DAYS))
          .limit(100),
        db
          .from('nonprofit_grant_applications')
          .select('id, deadline, status, reporting_requirements')
          .eq('nonprofit_id', nonprofitId)
          .limit(500),
        db
          .from('grant_application_milestones')
          .select('id, due_date, status')
          .eq('nonprofit_id', nonprofitId)
          .eq('status', 'pending')
          .gte('due_date', nowIso.slice(0, 10))
          .lte('due_date', ahead(MILESTONE_WINDOW_DAYS).slice(0, 10))
          .limit(100),
        db
          .from('nonprofit_events')
          .select('id, end_time, event_date, status')
          .eq('nonprofit_id', nonprofitId)
          .gte('event_date', new Date(now.getTime() - (ENDED_WINDOW_DAYS + 2) * day).toISOString())
          .lte('event_date', nowIso)
          .limit(100),
      ]);
      for (const res of [funds, grants, milestones, events]) {
        if (res.error) throw new Error(`date scan read failed: ${res.error.message}`);
      }
      const items: DueItem[] = [];
      for (const raw of funds.data ?? []) {
        const r = record(raw);
        const restricted = str(r.restriction_type);
        if (!restricted || restricted === 'unrestricted' || Number(r.balance ?? 0) <= 0) continue;
        const at = str(r.expires_at);
        if (at)
          items.push({
            trigger: 'fund.restriction_expiring',
            aggregateType: 'fund',
            aggregateId: String(r.id),
            dueAt: at,
          });
      }
      for (const raw of grants.data ?? []) {
        const r = record(raw);
        const status = (str(r.status) ?? '').toLowerCase();
        const decided = [
          'awarded',
          'declined',
          'rejected',
          'closed',
          'submitted',
          'withdrawn',
        ].includes(status);
        const deadline = str(r.deadline);
        if (deadline && !decided && Date.parse(deadline) <= Date.parse(ahead(GRANT_WINDOW_DAYS))) {
          items.push({
            trigger: 'grant.deadline_approaching',
            aggregateType: 'grant',
            aggregateId: String(r.id),
            dueAt: deadline,
          });
        }
        for (const due of reportDueDates(r.reporting_requirements)) {
          items.push({
            trigger: 'grant.report_due',
            aggregateType: 'grant',
            aggregateId: String(r.id),
            dueAt: due,
          });
        }
      }
      for (const raw of milestones.data ?? []) {
        const r = record(raw);
        const due = str(r.due_date);
        if (due) {
          items.push({
            trigger: 'grant.deadline_approaching',
            aggregateType: 'grant_application_milestone',
            aggregateId: String(r.id),
            dueAt: `${due}T23:59:59.000Z`,
            windowDays: MILESTONE_WINDOW_DAYS,
          });
        }
      }
      for (const raw of events.data ?? []) {
        const r = record(raw);
        if ((str(r.status) ?? '').toLowerCase() === 'cancelled') continue;
        const ended = str(r.end_time) ?? str(r.event_date);
        if (ended)
          items.push({
            trigger: 'event.ended',
            aggregateType: 'event',
            aggregateId: String(r.id),
            dueAt: ended,
          });
      }
      return items;
    },

    async enqueue(input: EnqueueJobInput): Promise<EnqueueResult> {
      const { data, error } = await db
        .from('phil_jobs')
        .insert({
          nonprofit_id: input.nonprofitId,
          user_id: input.userId,
          job_type: input.kind,
          status: 'pending',
          lane: 'worker',
          payload: input.payload,
          idempotency_key: input.idempotencyKey,
          run_after: input.runAfter.toISOString(),
        })
        .select('id')
        .single();
      // uq_phil_jobs_idempotency: the same install and minute is already queued.
      if (error?.code === '23505') return { status: 'duplicate' };
      if (error) return { status: 'failed', reason: error.message };
      return { status: 'queued', jobId: String(record(data).id ?? '') };
    },
  };
}
