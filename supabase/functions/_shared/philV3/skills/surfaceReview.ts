import {
  parseSurfaceProposal,
  SURFACE_CATALOG_MIRROR,
  type SurfaceProposal,
} from './buildSurface.io.ts';

type RecordValue = Record<string, unknown>;
function record(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function lookup(facts: RecordValue, path: unknown): { found: boolean; value: unknown } {
  if (typeof path !== 'string' || !path.trim()) return { found: false, value: null };
  let value: unknown = facts;
  for (const key of path.split('.')) {
    if (
      ['__proto__', 'constructor', 'prototype'].includes(key) ||
      !record(value) ||
      !Object.hasOwn(value, key)
    ) {
      return { found: false, value: null };
    }
    value = value[key];
  }
  return { found: true, value };
}
function recordedText(facts: RecordValue): Set<string> {
  const values = new Set<string>();
  const seen = new Set<object>();
  function visit(value: unknown, depth: number): void {
    if (typeof value === 'string') values.add(value);
    if (depth >= 8 || typeof value !== 'object' || value === null || seen.has(value)) return;
    seen.add(value);
    for (const child of Object.values(value)) visit(child, depth + 1);
  }
  visit(facts, 0);
  return values;
}

function measurement(facts: RecordValue, path: unknown): RecordValue | null {
  if (typeof path !== 'string' || !path.endsWith('.value')) return null;
  const parent = lookup(facts, path.slice(0, -6)).value;
  return record(parent) && typeof parent.label === 'string' && typeof parent.unit === 'string'
    ? parent
    : null;
}

function supportedText(value: string, strings: Set<string>): boolean {
  return strings.has(value) || /^(Proposal|General guidance|Evidence gap):\s+/.test(value);
}

/** Domain checks run on the actual descriptor, before it reaches a renderer. */
export function reviewSurface(
  text: string,
  facts: RecordValue,
): { value: SurfaceProposal | null; issues: string[] } {
  const proposal = parseSurfaceProposal(text);
  if (!proposal) return { value: null, issues: ['surface_json: expected a root and node list'] };
  const issues: string[] = [];
  if (proposal.nodes.length > 60) return { value: null, issues: ['surface_nodes: maximum 60'] };
  const nodes = new Map<string, RecordValue>();
  const strings = recordedText(facts);
  if (proposal.title && !supportedText(proposal.title, strings))
    issues.push('surface_title_needs_recorded_text_or_label');
  for (const [index, raw] of proposal.nodes.entries()) {
    const path = `node[${index}]`;
    if (!record(raw) || typeof raw.id !== 'string' || !raw.id.trim() || raw.id !== raw.id.trim()) {
      issues.push(`${path}.id_required`);
      continue;
    }
    if (nodes.has(raw.id)) issues.push(`${path}.duplicate_id`);
    nodes.set(raw.id, raw);
    const component = SURFACE_CATALOG_MIRROR.find((entry) => entry.name === raw.component);
    if (!component) {
      issues.push(`${path}.unsupported_component`);
      continue;
    }
    if (raw.props !== undefined && !record(raw.props)) issues.push(`${path}.props_must_be_object`);
    const props = record(raw.props) ? raw.props : {};
    for (const name of component.required) {
      if (typeof props[name] !== 'string' || !(props[name] as string).trim())
        issues.push(`${path}.${name}_required_string`);
    }
    for (const [name, value] of Object.entries(props)) {
      if (![...component.required, ...component.optional].includes(name))
        issues.push(`${path}.${name}_unsupported_prop`);
      if (typeof value !== 'string' || !value.trim())
        issues.push(`${path}.${name}_must_be_nonempty_string`);
      const choices = component.choices?.[name];
      if (choices && (typeof value !== 'string' || !choices.includes(value)))
        issues.push(`${path}.${name}_unsupported_choice`);
    }
    for (const name of component.bindings ?? []) {
      if (!lookup(facts, props[name]).found) issues.push(`${path}.${name}_must_bind_supplied_fact`);
    }
    if (
      raw.children !== undefined &&
      (!Array.isArray(raw.children) || raw.children.some((id) => typeof id !== 'string'))
    )
      issues.push(`${path}.children_must_be_ids`);
    if (!component.container && Array.isArray(raw.children) && raw.children.length > 0)
      issues.push(`${path}.leaf_has_children`);
    if (raw.component === 'MetricTile') {
      const value = lookup(facts, props.value).value;
      if (value !== null && (typeof value !== 'number' || !Number.isFinite(value)))
        issues.push(`${path}.metric_needs_number_or_null`);
      const meta = measurement(facts, props.value);
      if (facts.schema === 'phil.surface-facts.v1' && !meta)
        issues.push(`${path}.metric_needs_measurement_metadata`);
      if (meta && (props.label !== meta.label || props.unit !== meta.unit))
        issues.push(`${path}.metric_must_preserve_label_and_unit`);
    }
    if (raw.component === 'ProgressRow') {
      const value = lookup(facts, props.value).value;
      const target = lookup(facts, props.target).value;
      if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        typeof target !== 'number' ||
        !Number.isFinite(target) ||
        target <= 0
      ) {
        issues.push(`${path}.progress_needs_known_numbers_and_positive_target`);
      }
      const current = measurement(facts, props.value);
      const goal = measurement(facts, props.target);
      if (facts.schema === 'phil.surface-facts.v1' && (!current || !goal))
        issues.push(`${path}.progress_needs_measurement_metadata`);
      if (
        (current && props.label !== current.label) ||
        (current && goal && current.unit !== goal.unit)
      )
        issues.push(`${path}.progress_must_preserve_measurement_meaning`);
      if (
        facts.schema === 'phil.surface-facts.v1' &&
        (!goal ||
          goal.role !== 'target' ||
          goal.targetFor !== props.value ||
          typeof current?.scope !== 'string' ||
          goal.scope !== current.scope)
      )
        issues.push(`${path}.progress_needs_a_declared_target_for_this_measurement`);
    }
    if (raw.component === 'RecordList') {
      const value = lookup(facts, props.items).value;
      if (value !== null && !Array.isArray(value))
        issues.push(`${path}.records_need_array_or_null`);
    }
    if (
      raw.component === 'ActionButton' &&
      (!Array.isArray(facts.allowedActions) || !facts.allowedActions.includes(props.action))
    )
      issues.push(`${path}.action_not_available_in_this_view`);
    const captions: Record<string, string[]> = {
      Prose: ['text'],
      Panel: ['title'],
      MetricTile: ['subValue'],
      RecordList: ['emptyText'],
      ActionButton: ['hint'],
    };
    for (const key of captions[component.name] ?? []) {
      const text = props[key];
      const emptyViewAck = component.name === 'RecordList' && text === 'No rows in this view.';
      if (typeof text === 'string' && !emptyViewAck && !supportedText(text, strings))
        issues.push(`${path}.${key}_needs_recorded_text_or_visible_nonfactual_label`);
    }
  }
  if (!nodes.has(proposal.root)) issues.push('surface_root_missing');
  const visited = new Set<string>();
  const active = new Set<string>();
  function visit(id: string, depth: number): void {
    if (depth > 8) {
      issues.push('surface_depth_exceeds_8');
      return;
    }
    if (active.has(id)) {
      issues.push('surface_cycle');
      return;
    }
    if (visited.has(id)) {
      issues.push('surface_repeated_child');
      return;
    }
    const node = nodes.get(id);
    if (!node) {
      issues.push('surface_child_missing');
      return;
    }
    active.add(id);
    visited.add(id);
    if (Array.isArray(node.children))
      for (const child of node.children) if (typeof child === 'string') visit(child, depth + 1);
    active.delete(id);
  }
  if (nodes.has(proposal.root)) visit(proposal.root, 1);
  if (visited.size !== nodes.size) issues.push('surface_unreachable_nodes');
  return { value: issues.length === 0 ? proposal : null, issues };
}
