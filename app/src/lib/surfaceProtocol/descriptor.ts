/**
 * SurfaceDescriptorV1 — a generated screen, as data.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * SHAPE, AND WHY IT IS FLAT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Nodes are a FLAT list keyed by id, with containers naming their children by
 * id, rather than a nested tree. That is A2UI's choice and the reasoning holds
 * here: a flat list streams. A model can emit node after node and the client
 * can draw each one as it lands, instead of waiting for a deep object to close.
 * It also makes an incremental edit ("add a tile to the top panel") a one-node
 * append plus one children array touched, rather than a rewrite of a nested
 * structure the model has to reproduce exactly.
 *
 * `data` is held separately from the nodes, and components reach it through
 * `binding` props holding a dotted path. Keeping the numbers out of the tree is
 * what lets a surface generated in March re-render against August's figures
 * without asking a model anything.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * WHAT VALIDATION IS FOR
 * ─────────────────────────────────────────────────────────────────────────
 *
 * This runs on model output AND on rows read back from the database, because a
 * stored surface may predate a catalog change. Everything that survives here
 * reaches a renderer, so the rules are conservative:
 *
 *   - a component not in the catalog is rejected, never passed through
 *   - a prop not declared on that component is DROPPED, so an injected
 *     `onClick` or `dangerouslySetInnerHTML` cannot ride along
 *   - a child id that does not resolve is dropped rather than left dangling
 *   - a cycle is rejected, since a renderer walking one never terminates
 *
 * The reachability argument for the whole protocol is that last set. A
 * descriptor cannot express behaviour, only arrangement, so the worst a
 * compromised generator achieves is an ugly screen.
 */
import {
  isCatalogComponent,
  SURFACE_CATALOG,
  type CatalogComponentName,
  type CatalogEntry,
  type PropSpec,
} from './catalog';

export const SURFACE_PROTOCOL_VERSION = 1 as const;

const MAX_NODES = 60;
const MAX_DEPTH = 8;

export interface SurfaceNodeV1 {
  id: string;
  component: CatalogComponentName;
  props: Record<string, unknown>;
  /** Container children, by id. Empty for leaves. */
  children: string[];
}

export interface SurfaceDescriptorV1 {
  version: typeof SURFACE_PROTOCOL_VERSION;
  /** Id of the node to start drawing from. */
  root: string;
  nodes: SurfaceNodeV1[];
  /** Values that `binding` props resolve against. */
  data: Record<string, unknown>;
}

export interface SurfaceIssue {
  path: string;
  message: string;
}

export interface SurfaceResult {
  ok: boolean;
  descriptor: SurfaceDescriptorV1 | null;
  issues: SurfaceIssue[];
  /** Props removed because the catalog does not declare them. */
  droppedProps: string[];
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Coerce one prop against its declared kind, or reject it. */
type CoerceOk = { ok: true; value: unknown };
type CoerceFail = { ok: false; reason: string };
type Coerced = CoerceOk | CoerceFail;

function coerceProp(spec: PropSpec, value: unknown): Coerced {
  switch (spec.kind) {
    case 'string':
    case 'binding':
    case 'action': {
      const s = str(value);
      if (!s) return { ok: false, reason: 'expects text' };
      if (spec.oneOf && !spec.oneOf.includes(s)) {
        return { ok: false, reason: `must be one of ${spec.oneOf.join(', ')}` };
      }
      return { ok: true, value: s };
    }
    case 'number':
      return typeof value === 'number' && Number.isFinite(value)
        ? { ok: true, value }
        : { ok: false, reason: 'expects a number' };
    case 'boolean':
      return typeof value === 'boolean'
        ? { ok: true, value }
        : { ok: false, reason: 'expects true or false' };
    case 'string[]': {
      if (!Array.isArray(value)) return { ok: false, reason: 'expects a list' };
      return { ok: true, value: value.map(str).filter(Boolean) };
    }
    default:
      return { ok: false, reason: 'unknown prop kind' };
  }
}

export function parseSurfaceDescriptor(candidate: unknown): SurfaceResult {
  const issues: SurfaceIssue[] = [];
  const droppedProps: string[] = [];

  if (!candidate || typeof candidate !== 'object') {
    return {
      ok: false,
      descriptor: null,
      issues: [{ path: 'surface', message: 'Not a surface.' }],
      droppedProps,
    };
  }
  const raw = candidate as Record<string, unknown>;
  const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : [];

  if (rawNodes.length === 0) issues.push({ path: 'nodes', message: 'A surface needs a node.' });
  if (rawNodes.length > MAX_NODES) {
    issues.push({ path: 'nodes', message: `A surface may hold at most ${MAX_NODES} nodes.` });
  }

  const nodes: SurfaceNodeV1[] = [];
  const byId = new Map<string, SurfaceNodeV1>();

  rawNodes.slice(0, MAX_NODES).forEach((entry, index) => {
    const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const id = str(row.id);
    const component = row.component;
    const at = `nodes.${index}`;

    if (!id) {
      issues.push({ path: at, message: 'Every node needs an id.' });
      return;
    }
    if (byId.has(id)) {
      issues.push({ path: at, message: `Duplicate node id "${id}".` });
      return;
    }
    if (!isCatalogComponent(component)) {
      issues.push({ path: at, message: `"${String(component)}" is not in the catalog.` });
      return;
    }

    const spec = SURFACE_CATALOG[component] as CatalogEntry;
    const rawProps = (row.props && typeof row.props === 'object' ? row.props : {}) as Record<
      string,
      unknown
    >;
    const props: Record<string, unknown> = {};

    for (const [propName, propValue] of Object.entries(rawProps)) {
      const propSpec = spec.props[propName];
      if (!propSpec) {
        // Undeclared props never reach a renderer. This is the line that stops
        // an injected event handler or raw-HTML prop riding in on a surface.
        droppedProps.push(`${component}.${propName}`);
        continue;
      }
      const coerced: Coerced = coerceProp(propSpec, propValue);
      if (coerced.ok === true) {
        props[propName] = coerced.value;
      } else {
        issues.push({ path: `${at}.props.${propName}`, message: `${propName} ${coerced.reason}.` });
      }
    }

    for (const [propName, propSpec] of Object.entries(spec.props)) {
      if (propSpec.required && props[propName] === undefined) {
        issues.push({
          path: `${at}.props.${propName}`,
          message: `${component} needs ${propName}.`,
        });
      }
    }

    const children =
      spec.container && Array.isArray(row.children) ? row.children.map(str).filter(Boolean) : [];

    const node: SurfaceNodeV1 = { id, component, props, children };
    nodes.push(node);
    byId.set(id, node);
  });

  // Children referencing nodes that did not survive would leave a renderer
  // walking into nothing, so they are pruned rather than reported and kept.
  for (const node of nodes) {
    node.children = node.children.filter((childId) => byId.has(childId));
  }

  const root = str(raw.root) || nodes[0]?.id || '';
  if (!root || !byId.has(root)) {
    issues.push({ path: 'root', message: 'The root node is missing.' });
  }

  // A cycle makes the renderer recur forever. Cheaper to refuse than to guard
  // every walk downstream.
  if (byId.has(root)) {
    const seen = new Set<string>();
    const walk = (id: string, depth: number): void => {
      if (depth > MAX_DEPTH) {
        issues.push({ path: `nodes.${id}`, message: 'Nested too deeply.' });
        return;
      }
      if (seen.has(id)) {
        issues.push({ path: `nodes.${id}`, message: 'These nodes contain each other.' });
        return;
      }
      seen.add(id);
      for (const child of byId.get(id)?.children ?? []) walk(child, depth + 1);
      seen.delete(id);
    };
    walk(root, 0);
  }

  const data = (raw.data && typeof raw.data === 'object' ? raw.data : {}) as Record<
    string,
    unknown
  >;
  const ok = issues.length === 0;

  return {
    ok,
    descriptor: ok ? { version: SURFACE_PROTOCOL_VERSION, root, nodes, data } : null,
    issues,
    droppedProps,
  };
}

/** Resolve a `binding` prop like "metrics.trees" against the descriptor's data. */
export function resolveBinding(data: Record<string, unknown>, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (acc, key) =>
        acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[key] : undefined,
      data,
    );
}

/** Nodes in draw order from the root. Cycles are already rejected by parse. */
export function flattenFromRoot(descriptor: SurfaceDescriptorV1): SurfaceNodeV1[] {
  const byId = new Map(descriptor.nodes.map((n) => [n.id, n]));
  const out: SurfaceNodeV1[] = [];
  const walk = (id: string) => {
    const node = byId.get(id);
    if (!node) return;
    out.push(node);
    node.children.forEach(walk);
  };
  walk(descriptor.root);
  return out;
}
