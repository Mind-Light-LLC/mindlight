/**
 * Pure logic for the `build_surface` skill: the intent predicate, the component
 * catalog as prompt text, the provider JSON schema, and the parse.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * THE MIRROR, AND THE DRIFT GUARD
 * ─────────────────────────────────────────────────────────────────────────
 *
 * The catalog's home is `src/lib/surfaceProtocol/catalog.ts`, on the client,
 * because the client is what renders and therefore what a descriptor must
 * satisfy. Edge cannot import from `src/`, so the component names and their
 * required props are MIRRORED below, the same way `envelope.ts` and the LAM
 * catalogs are mirrored.
 *
 * A mirror is a claim, so it is checked: `surfaceCatalogMirror.test.ts` on the
 * client compares this list against the real catalog and fails on drift. If it
 * ever does drift the failure is soft rather than dangerous, since the client
 * validator still rejects anything it does not know: the model would be told
 * about a component that does not exist, emit one, and the surface would render
 * "cannot show yet". Annoying, not unsafe. The test exists so it stays theoretical.
 */

// ─── Intent ──────────────────────────────────────────────────────────────────

/**
 * Composing a view is a different request from building a form or a card, so
 * this predicate is narrow and the negative guard keeps card / form / letter
 * phrasing with the skills that own it. `build_surface` registers AFTER
 * `build_card` for the same reason.
 */
const SURFACE_INTENT_KEYWORDS: readonly string[] = [
  'dashboard',
  'overview of',
  'at a glance',
  'summary view',
  'show me the numbers',
  'lay out',
  'compose a view',
  'build a view',
  'workspace for',
  'headline numbers',
  'custom ui',
  'ui screen',
  'screen for',
  'view for',
];

const SURFACE_NEGATIVE_GUARD: readonly string[] = [
  'form',
  'intake form',
  'intake card',
  'survey',
  'letter',
  'email',
  'grant application',
  'grant proposal',
  'proposal',
  'card for',
];

export function matchesBuildSurfaceIntent(text: string): boolean {
  const lower = text.toLowerCase();
  if (SURFACE_NEGATIVE_GUARD.some((word) => lower.includes(word))) return false;
  return SURFACE_INTENT_KEYWORDS.some((phrase) => lower.includes(phrase));
}

// ─── The catalog mirror ──────────────────────────────────────────────────────

export interface MirroredComponent {
  name: string;
  doc: string;
  container: boolean;
  required: readonly string[];
  optional: readonly string[];
  bindings?: readonly string[];
  choices?: Readonly<Record<string, readonly string[]>>;
}

const GAPS = ['tight', 'normal', 'loose'];
const ICONS = ['sprout', 'users', 'map-pin', 'chart', 'clock', 'dollar', 'check', 'box'];
const ACCENTS = ['programs', 'financials', 'campaigns', 'events', 'grants', 'donors'];

/** Mirror of `SURFACE_CATALOG`. Checked by the client drift test. */
export const SURFACE_CATALOG_MIRROR: readonly MirroredComponent[] = [
  {
    name: 'Stack',
    doc: 'Vertical group.',
    container: true,
    required: [],
    optional: ['gap'],
    choices: { gap: GAPS },
  },
  {
    name: 'Row',
    doc: 'Horizontal group that wraps.',
    container: true,
    required: [],
    optional: ['gap'],
    choices: { gap: GAPS },
  },
  {
    name: 'Panel',
    doc: 'A titled glass card grouping a section.',
    container: true,
    required: [],
    optional: ['title', 'accent'],
    choices: { accent: ACCENTS },
  },
  {
    name: 'MetricTile',
    doc: 'One headline number: icon, title, value, unit.',
    container: false,
    required: ['label', 'value', 'unit', 'icon'],
    bindings: ['value'],
    optional: ['accent', 'subValue'],
    choices: { icon: ICONS, accent: ACCENTS },
  },
  {
    name: 'ProgressRow',
    doc: 'A labelled bar for something with a target.',
    container: false,
    required: ['label', 'value', 'target'],
    bindings: ['value', 'target'],
    optional: ['accent'],
    choices: { accent: ACCENTS },
  },
  {
    name: 'RecordList',
    doc: 'A short list of rows read from data.',
    container: false,
    required: ['items'],
    bindings: ['items'],
    optional: ['emptyText'],
  },
  {
    name: 'Prose',
    doc: 'A paragraph of plain text.',
    container: false,
    required: ['text'],
    optional: ['tone'],
    choices: { tone: ['normal', 'muted', 'warning'] },
  },
  {
    name: 'ActionButton',
    doc: 'Starts an already-registered action. Cannot invent behaviour.',
    container: false,
    required: ['label', 'action'],
    optional: ['hint'],
  },
] as const;

/** The catalog as prompt text, derived from the mirror rather than hand-written. */
export function surfaceCatalogPrompt(): string {
  return SURFACE_CATALOG_MIRROR.map((c) => {
    const req = c.required.length > 0 ? ` required: ${c.required.join(', ')}.` : '';
    const opt = c.optional.length > 0 ? ` optional: ${c.optional.join(', ')}.` : '';
    const holds = c.container ? ' Holds children by id.' : '';
    const choices = Object.entries(c.choices ?? {})
      .map(([key, values]) => ` ${key}: ${values.join(' | ')}.`)
      .join('');
    return `- ${c.name}: ${c.doc}${holds}${req}${opt}${choices}`;
  }).join('\n');
}

// ─── The prompt ──────────────────────────────────────────────────────────────

export interface SurfacePromptArgs {
  request: string;
  orgName: string;
  /** The facts the surface may bind to, already resolved. Keys become paths. */
  facts: Record<string, unknown>;
}

/**
 * The prompt states the two rules that make a surface honest rather than
 * impressive: bind only to facts that were supplied, and never invent a number.
 * A tile whose binding does not resolve renders "Not yet", which is the correct
 * outcome for a fact the org has not recorded.
 */
export function buildSurfacePrompt(args: SurfacePromptArgs): string {
  return [
    `Compose a workspace view for ${args.orgName}.`,
    `The request: ${args.request}`,
    '',
    'You may only use these components:',
    surfaceCatalogPrompt(),
    '',
    'These are the only facts available. A value prop is a dotted path into them:',
    JSON.stringify(args.facts, null, 2),
    '',
    'Rules:',
    '1. Bind every number to a path in the facts above. Never write a number inline.',
    '2. Never invent a fact. Leave absent facts out. A supplied null is not yet recorded, never zero.',
    '3. Every MetricTile needs a unit. A bare number is not a measurement.',
    '   Bind measurement objects through their value path, preserving their exact label and unit.',
    '4. Give each node a short unique id. A container lists its children by id.',
    '5. Choose an arrangement around the decision the user needs to make: compare, review, or act.',
    '   Group only related measures. Use a progress bar only with known values and a positive target.',
    '6. Prose, headings, subtitles, and hints must quote supplied text or start with Proposal:, General guidance:, or Evidence gap:.',
    '   Propose useful improvements without inventing activities, outcomes, client details, or money.',
    '7. Review the design for a busy staff member: clear units, meaningful groups, and a concrete next step.',
    '8. ActionButton may name only an action in facts.allowedActions. If none are supplied, propose a next step in Prose.',
    '9. With versioned facts, a progress target must declare role: target, targetFor: the current value path, and matching scope and unit. Recorded counts are not goals.',
  ].join('\n');
}

// ─── The provider schema ─────────────────────────────────────────────────────

/** Handed to `provider.generate({ responseSchema })` so the JSON comes back strict. */
export const SURFACE_PROPOSAL_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    root: { type: 'string' },
    nodes: {
      type: 'array',
      maxItems: 60,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          component: {
            type: 'string',
            enum: SURFACE_CATALOG_MIRROR.map((c) => c.name),
          },
          props: { type: 'object' },
          children: { type: 'array', items: { type: 'string' } },
        },
        required: ['id', 'component'],
      },
    },
  },
  required: ['root', 'nodes'],
};

export interface SurfaceProposal {
  title?: string;
  root: string;
  nodes: unknown[];
}

/**
 * Parse strict JSON into a proposal. Shape only: the client's
 * `parseSurfaceDescriptor` is what validates against the catalog, so this
 * deliberately does not duplicate that logic and cannot fall out of step with it.
 */
export function parseSurfaceProposal(raw: string): SurfaceProposal | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as Record<string, unknown>;
    const nodes = Array.isArray(obj.nodes) ? obj.nodes : [];
    if (nodes.length === 0) return null;
    const root = typeof obj.root === 'string' && obj.root.trim() ? obj.root.trim() : '';
    if (!root) return null;
    const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : undefined;
    return title ? { title, root, nodes } : { root, nodes };
  } catch {
    return null;
  }
}
