import type { WidgetTab, WidgetTrigger } from '@lib/widgetDescriptorV1';
import { STARTER_TASKS } from '@lib/widgetStarterCatalog';
import type { StarterTask } from '@lib/widgetStarterCatalog';
import { TaskBankError, taskBankApi } from '../taskBank';
import type { TaskBankResult, TaskSchedule, TaskTemplateRow } from '../taskBank';
import { TEMPLATE_COLUMNS, toRows, toTemplateRow } from '../taskBank/taskBankRows';
import {
  currentUserId,
  db,
  dbFailure,
  invalid,
  noRowsTouched,
  shapeFailure,
  signedOut,
} from './widgetDb';
import { fail, placeInstall } from './widgetPlacement';
import { isWidgetTab } from './widgetTypes';
import type { SeedStarterResult, WidgetInstall } from './widgetTypes';

/**
 * seedStarterSet: a tab's starter tasks on an org's layout, at Suggest.
 * Idempotent: an org template matched by name (unique per tab in the catalog)
 * is reused, and one already live on the tab is skipped.
 *
 * Who may seed: the templates are the org's own (so one can later go Auto),
 * and task_templates_insert admits only an owner, founder, ED or admin seat.
 * That RLS is the boundary. The seat read below refuses everyone else before
 * any write, so a re-seed over existing templates is refused too.
 */

const SEED_ROLE_MESSAGE =
  'Adding the starter set needs an owner, founder, executive director or admin.';
const OWN_TEMPLATE_CAP = 200;
const TAB_INSTALL_CAP = 500;
const ADMIN_TEAM_ROLES: Record<string, 'owner' | 'admin'> = {
  owner: 'owner',
  founder: 'owner',
  admin: 'admin',
  executive_director: 'admin',
};

type Result<T> = Promise<TaskBankResult<T>>;

type Seat = { role?: unknown; operator_role?: unknown };
const seatRows = (data: unknown): Seat[] => (Array.isArray(data) ? (data as Seat[]) : []);

/** Same predicate as the migration's admin test, read from the caller's own seat rows. */
async function callerIsOrgAdmin(nonprofitId: string, userId: string): Result<boolean> {
  const [admins, team] = await Promise.all([
    db()
      .from('nonprofit_admins')
      .select('role')
      .eq('nonprofit_id', nonprofitId)
      .eq('user_id', userId)
      .eq('status', 'active')
      .limit(5),
    db()
      .from('nonprofit_team')
      .select('role, operator_role')
      .eq('nonprofit_id', nonprofitId)
      .eq('profile_id', userId)
      .eq('status', 'active')
      .limit(5),
  ]);
  const seatError = admins.error ?? team.error;
  if (seatError) return fail(dbFailure(seatError, 'Your seat could not be read.'));
  const isAdmin = seatRows(admins.data).some((r) => r.role === 'owner' || r.role === 'admin');
  const isTeamAdmin = seatRows(team.data).some((r) => {
    const operator = typeof r.operator_role === 'string' ? r.operator_role : null;
    const legacy = typeof r.role === 'string' ? r.role.trim().toLowerCase() : '';
    const effective = operator ?? ADMIN_TEAM_ROLES[legacy] ?? 'operator';
    return effective === 'owner' || effective === 'admin';
  });
  return { data: isAdmin || isTeamAdmin, error: null };
}

/**
 * The template bank's coarse schedule for a descriptor trigger. The exact cron
 * rides on the install's own schedule column.
 */
export function templateSchedule(trigger: WidgetTrigger): {
  schedule: TaskSchedule;
  scheduleEvent: string | null;
  cron: string | null;
} {
  if ('event' in trigger) return { schedule: 'on_event', scheduleEvent: trigger.event, cron: null };
  const [, , dayOfMonth = '*', , dayOfWeek = '*'] = trigger.schedule.trim().split(/\s+/);
  const schedule: TaskSchedule =
    dayOfMonth !== '*' ? 'monthly' : /^\d$/.test(dayOfWeek) ? 'weekly' : 'daily';
  return { schedule, scheduleEvent: null, cron: trigger.schedule };
}

/** Create the org's own template for a starter, then attach its descriptor. */
async function createStarterTemplate(
  nonprofitId: string,
  starter: StarterTask,
): Result<TaskTemplateRow> {
  const d = starter.descriptor;
  const { schedule, scheduleEvent } = templateSchedule(d.trigger);
  const created = await taskBankApi.createTemplate({
    authorNonprofitId: nonprofitId,
    name: d.title,
    summary: d.summary,
    instructions: `${d.summary}\n\nReads: ${d.reads.join(', ')}.`,
    allowedActions: d.actions,
    schedule,
    scheduleEvent,
    defaultLevel: d.defaultLevel,
    sizeUnits: d.units,
  });
  if (created.error || !created.data) return fail(created.error);
  const id = created.data.id;
  const res = await db()
    .from('task_templates')
    .update({ descriptor: d })
    .eq('id', id)
    .select('id')
    .maybeSingle();
  if (res.error) return fail(dbFailure(res.error, 'The starter descriptor could not be saved.'));
  if (res.data === null) return fail(noRowsTouched('The descriptor'));
  return { data: created.data, error: null };
}

export async function seedStarterSet(
  nonprofitId: string,
  tab: WidgetTab,
): Result<SeedStarterResult> {
  if (!nonprofitId || !isWidgetTab(tab))
    return fail(invalid('An org and a known tab are required.'));
  const userId = await currentUserId();
  if (!userId) return fail(signedOut('add the starter widgets'));
  const admin = await callerIsOrgAdmin(nonprofitId, userId);
  if (admin.error) return fail(admin.error);
  if (!admin.data) return fail(new TaskBankError(SEED_ROLE_MESSAGE, 'forbidden'));

  const starters = STARTER_TASKS.filter((s) => s.descriptor.tab === tab);
  const result: SeedStarterResult = {
    tab,
    templatesCreated: 0,
    installed: [],
    alreadyInstalled: 0,
  };
  if (starters.length === 0) return { data: result, error: null };

  const own = await db()
    .from('task_templates')
    .select(TEMPLATE_COLUMNS)
    .eq('author_nonprofit_id', nonprofitId)
    .eq('kind', 'task')
    .is('deleted_at', null)
    .in(
      'name',
      starters.map((s) => s.descriptor.title),
    )
    .limit(OWN_TEMPLATE_CAP);
  if (own.error) return fail(dbFailure(own.error, 'The org templates could not be read.'));
  const ownRows = toRows(own.data, toTemplateRow);
  if (!ownRows) return fail(shapeFailure('org template list'));
  const byName = new Map(ownRows.map((t) => [t.name, t]));

  const live = await db()
    .from('task_installs')
    .select('template_id')
    .eq('nonprofit_id', nonprofitId)
    .eq('tab', tab)
    .is('parent_install_id', null)
    .is('retired_at', null)
    .is('deleted_at', null)
    .limit(TAB_INSTALL_CAP);
  if (live.error) return fail(dbFailure(live.error, 'The layout could not be read.'));
  if (!Array.isArray(live.data)) return fail(shapeFailure('layout'));
  const liveTemplates = new Set(
    (live.data as Array<{ template_id?: unknown } | null>).map((r) => r?.template_id),
  );

  for (const starter of starters) {
    let template = byName.get(starter.descriptor.title);
    if (!template) {
      const created = await createStarterTemplate(nonprofitId, starter);
      if (created.error || !created.data) return fail(created.error);
      template = created.data;
      result.templatesCreated += 1;
    }
    if (liveTemplates.has(template.id)) {
      result.alreadyInstalled += 1;
      continue;
    }
    const placed: TaskBankResult<WidgetInstall> = await placeInstall(
      {
        nonprofitId,
        templateId: template.id,
        pinnedVersion: template.current_version,
        tab,
        level: 'suggest',
        schedule: templateSchedule(starter.descriptor.trigger).cron,
      },
      userId,
    );
    if (placed.error || !placed.data) return fail(placed.error);
    result.installed.push(placed.data);
    liveTemplates.add(template.id);
  }
  return { data: result, error: null };
}
