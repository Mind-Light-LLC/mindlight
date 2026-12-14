/**
 * Drift guard for the browser mirror of the Edge widget descriptor contract.
 *
 * Cross-runtime imports are forbidden, so `widgetDescriptorV1.ts` restates
 * what `supabase/functions/_shared/widgets/descriptorV1.ts` declares. This
 * reads the Edge file as TEXT (it is Deno, with `.ts` specifiers Vitest does
 * not resolve) and fails when a closed list, a limit, or an exported type
 * stops agreeing. A new Edge constant fails here until it is mirrored or named
 * server-only below, so the decision is made on purpose.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WIDGET_VIEW_MAX_FILTERS } from './widgetDescriptorV1';
import * as mirror from './widgetDescriptorV1';

const EDGE_FILE = resolve(__dirname, '../../supabase/functions/_shared/widgets/descriptorV1.ts');
const MIRROR_FILE = resolve(__dirname, './widgetDescriptorV1.ts');
const NAV_FILE = resolve(__dirname, '../features/phil/shell/navigation.ts');

/** Server-only: titles are judged, and results produced, when the server parses. */
const SERVER_ONLY = new Set(['WIDGET_TITLE_VERBS']);
const SERVER_ONLY_TYPES = new Set(['ParseWidgetDescriptorResult']);

function edgeLists(source: string): Map<string, string[]> {
  const lists = new Map<string, string[]>();
  for (const m of source.matchAll(/export const (WIDGET_[A-Z_]+) = \[([\s\S]*?)\] as const;/g)) {
    lists.set(
      m[1],
      [...m[2].matchAll(/'([^']+)'/g)].map((v) => v[1]),
    );
  }
  return lists;
}

function edgeNumbers(source: string): Map<string, number> {
  const numbers = new Map<string, number>();
  for (const m of source.matchAll(/export const (WIDGET_[A-Z_]+) = (\d+)( as const)?;/g)) {
    numbers.set(m[1], Number(m[2]));
  }
  return numbers;
}

/**
 * Every `export type X = ...;` statement, whitespace-collapsed. A `{` block is
 * taken whole to its closing `};`, so a field's own `;` cannot end the match.
 */
function exportedTypes(source: string): string[] {
  return [
    ...source.matchAll(/^export type (\w+) = (?:\{\n[\s\S]*?\n\}|(?:\n\s*\| [^\n]+)+|[^\n]*);$/gm),
  ]
    .filter((m) => !SERVER_ONLY_TYPES.has(m[1]))
    .map((m) => m[0].replace(/\s+/g, ' ').replace(/ ?([{}]) ?/g, '$1'))
    .sort();
}

/** The `id:` of every entry in WORKSPACE_NAV_PILLS, in declared order. */
function pillIds(source: string): string[] {
  const block = /export const WORKSPACE_NAV_PILLS[^=]*= \[([\s\S]*?)\n\];/.exec(source)?.[1] ?? '';
  return [...block.matchAll(/\bid: '([^']+)'/g)].map((m) => m[1]);
}

const edgeSource = readFileSync(EDGE_FILE, 'utf8');
const mirrorValues = mirror as unknown as Record<string, unknown>;

describe('widgetDescriptorV1 mirrors the Edge descriptor contract', () => {
  it('reads non-empty lists and limits from the Edge file', () => {
    // Guards against the regexes silently matching nothing after a reformat.
    expect(edgeLists(edgeSource).size).toBeGreaterThanOrEqual(6);
    expect(edgeNumbers(edgeSource).size).toBeGreaterThanOrEqual(6);
  });

  it('carries every Edge closed list, in the same order', () => {
    for (const [name, values] of edgeLists(edgeSource)) {
      if (SERVER_ONLY.has(name)) continue;
      expect(mirrorValues[name], name).toEqual(values);
    }
  });

  it('carries every Edge limit with the same value', () => {
    for (const [name, value] of edgeNumbers(edgeSource)) {
      expect(mirrorValues[name], name).toBe(value);
    }
  });

  it('declares no list or limit the Edge file lacks', () => {
    const edgeNames = new Set([...edgeLists(edgeSource).keys(), ...edgeNumbers(edgeSource).keys()]);
    const mirrorNames = Object.keys(mirrorValues).filter((name) => name.startsWith('WIDGET_'));
    expect(mirrorNames.filter((name) => !edgeNames.has(name))).toEqual([]);
  });

  it('types a starter-shaped task the closed lists accept', () => {
    const sample: mirror.WidgetDescriptorV1 = {
      version: mirror.WIDGET_DESCRIPTOR_VERSION,
      kind: 'task',
      title: 'Flag restricted funds expiring',
      tab: 'financials',
      trigger: { event: 'fund.restriction_expiring' },
      reads: ['nonprofit_funds.expires_at'],
      actions: ['financial-funds'],
      forbids: ['move_money'],
      defaultLevel: 'approve',
      units: 1,
      summary: 'Restricted funds that expire soon.',
    };
    expect(mirror.WIDGET_KINDS).toContain(sample.kind);
    expect(mirror.WIDGET_TABS).toContain(sample.tab);

    const sampleView: mirror.WidgetDescriptorV1 = {
      version: mirror.WIDGET_DESCRIPTOR_VERSION,
      kind: 'view',
      title: 'Grant timeline',
      tab: 'grants',
      mark: 'gantt',
      dataset: 'grants_portfolio',
      aggregation: 'schedule',
      groupBy: 'stage',
      metric: 'amount',
      window: 'fiscal_year',
      span: 'wide',
      detailLevel: 'records',
      filters: [{ field: 'stage', op: 'in', value: 'awarded,submitted' }],
      summary: 'Active grant timeline across stages.',
    };
    expect(mirror.WIDGET_KINDS).toContain(sampleView.kind);
    expect(mirror.WIDGET_VIEW_MARKS).toContain(sampleView.mark);
    expect(mirror.WIDGET_VIEW_DATASETS).toContain(sampleView.dataset);
    expect(mirror.WIDGET_VIEW_DATASETS).toEqual(
      expect.arrayContaining([
        'cases_caseload',
        'eligibility_verifications',
        'proof_locked_disbursements',
        'audit_trail_receipts',
      ]),
    );
    expect(mirror.WIDGET_TRIGGER_EVENTS).toEqual(
      expect.arrayContaining([
        'case.intake_submitted',
        'verification.expiring',
        'verification.proof_completed',
        'disbursement.proof_locked',
      ]),
    );
    expect(WIDGET_VIEW_MAX_FILTERS).toBe(4);
  });

  it('exports the same types, field for field', () => {
    const mirrorTypes = exportedTypes(readFileSync(MIRROR_FILE, 'utf8'));
    expect(mirrorTypes.length).toBeGreaterThan(0);
    expect(mirrorTypes).toEqual(exportedTypes(edgeSource));
  });
});

/**
 * Rail pills that take no widgets, by name, each with the decision behind it.
 * Every other pill is a widget tab (decided 2026-10-08), and this list is the
 * only way out of that rule, so an exemption is always made on purpose.
 *
 * `team-chat`: Dishant, 2026-11-17 ("B, exempt it"). Team Chat is a chat
 * window, not a card page, so it has no widget grid to place a widget on.
 * Making it a widget tab would also mean widening both tab CHECK constraints
 * in the database (task_templates, task_installs) in the same change. Take it
 * off this list if cards ever come to Team Chat, and widen all three then.
 */
const NO_WIDGET_PILLS = new Set(['team-chat']);

describe('widget tabs are the workspace pill ids', () => {
  it('lists exactly the WORKSPACE_NAV_PILLS ids that take widgets, in rail order', () => {
    const ids = pillIds(readFileSync(NAV_FILE, 'utf8')).filter((id) => !NO_WIDGET_PILLS.has(id));
    expect(ids.length).toBeGreaterThanOrEqual(10);
    expect(edgeLists(edgeSource).get('WIDGET_TABS')).toEqual(ids);
  });

  it('never lists an exempt pill as a widget tab', () => {
    // Half an exemption is worse than none: a tab the descriptor accepts and
    // the rule above skips would be held to nothing at all.
    const tabs = edgeLists(edgeSource).get('WIDGET_TABS') ?? [];
    for (const id of NO_WIDGET_PILLS) {
      expect(tabs, `${id} is exempt here and listed in WIDGET_TABS`).not.toContain(id);
    }
  });
});
