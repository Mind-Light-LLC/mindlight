/**
 * The component catalog: the only things a model is allowed to ask us to draw.
 *
 * This is the load-bearing idea of the whole protocol, and it is borrowed
 * openly from Google's A2UI (Dec 2025): the client holds a catalog of trusted,
 * pre-approved components, and an agent may only *reference* them. UI travels
 * as data, never as code, so there is no path from model output to script
 * execution and no way for a generated surface to carry its own styling.
 *
 * Two properties follow from that, and both are the point:
 *
 *   THEMING IS AUTOMATIC. A component's appearance lives in our renderer, so a
 *   generated surface is correct in the morning and evening scenes without the
 *   generator ever seeing a colour. When the design system moves, every
 *   previously generated surface moves with it.
 *
 *   THE CEILING IS THIS FILE. If a program needs an interaction that is not
 *   here, no amount of prompting produces it: a human adds the component
 *   first. That is a real limitation and it is deliberate. It is what makes
 *   the surface safe to render in another organisation's session.
 *
 * Adding a component means adding an entry here AND a branch in the renderer.
 * A catalog entry with no renderer branch fails the contract test, on purpose,
 * because a descriptor that validates and then draws nothing is the worst of
 * both worlds.
 */

/** What kind of value a prop holds. Deliberately small. */
export type PropKind = 'string' | 'number' | 'boolean' | 'string[]' | 'binding' | 'action';

export interface PropSpec {
  kind: PropKind;
  required?: boolean;
  /** Allowed values, for enum-ish string props. */
  oneOf?: readonly string[];
  /** One line, written for the model. This is the prompt surface. */
  doc: string;
}

export interface CatalogEntry {
  /** One line telling the generator when to reach for this. */
  doc: string;
  props: Record<string, PropSpec>;
  /** May this component hold other components? */
  container?: boolean;
}

/**
 * `binding` props do not carry a value, they carry a path into the descriptor's
 * `data` block, e.g. `"metrics.trees_planted"`. Keeping data out of the
 * component tree is what lets the same surface re-render against fresh numbers
 * without the model being asked again.
 */
export const SURFACE_CATALOG = {
  Stack: {
    doc: 'Vertical group. The default way to put things one under another.',
    container: true,
    props: {
      gap: {
        kind: 'string',
        oneOf: ['tight', 'normal', 'loose'],
        doc: 'Spacing between children.',
      },
    },
  },

  Row: {
    doc: 'Horizontal group that wraps on small screens.',
    container: true,
    props: {
      gap: {
        kind: 'string',
        oneOf: ['tight', 'normal', 'loose'],
        doc: 'Spacing between children.',
      },
    },
  },

  Panel: {
    doc: 'A titled glass card. Use to group a section of a workspace.',
    container: true,
    props: {
      title: { kind: 'string', doc: 'Section heading, in sentence case.' },
      accent: {
        kind: 'string',
        oneOf: ['programs', 'financials', 'campaigns', 'events', 'grants', 'donors'],
        doc: 'Which workspace this section belongs to. Sets the accent hue.',
      },
    },
  },

  MetricTile: {
    doc: 'One headline number: icon, title, value, unit. The unit is required because a bare number is not a measurement.',
    props: {
      label: {
        kind: 'string',
        required: true,
        doc: 'What is being counted, e.g. "Trees planted".',
      },
      value: { kind: 'binding', required: true, doc: 'Path in data to the number.' },
      unit: {
        kind: 'string',
        required: true,
        doc: 'Unit of measurement, e.g. "trees", "hrs", "%".',
      },
      icon: {
        kind: 'string',
        required: true,
        oneOf: ['sprout', 'users', 'map-pin', 'chart', 'clock', 'dollar', 'check', 'box'],
        doc: 'Icon fitted to the metric.',
      },
      accent: {
        kind: 'string',
        oneOf: ['programs', 'financials', 'campaigns', 'events', 'grants', 'donors'],
        doc: 'Icon colour.',
      },
      subValue: { kind: 'string', doc: 'A quieter line under the number.' },
    },
  },

  ProgressRow: {
    doc: 'A labelled bar for something with a target, e.g. shifts filled.',
    props: {
      label: { kind: 'string', required: true, doc: 'What is progressing.' },
      value: { kind: 'binding', required: true, doc: 'Path to the current number.' },
      target: { kind: 'binding', required: true, doc: 'Path to the target number.' },
      accent: {
        kind: 'string',
        oneOf: ['programs', 'financials', 'campaigns', 'events', 'grants', 'donors'],
        doc: 'Bar colour.',
      },
    },
  },

  RecordList: {
    doc: 'A short list of rows read from data, each with a label and a value.',
    props: {
      items: { kind: 'binding', required: true, doc: 'Path to an array of {label, value}.' },
      emptyText: { kind: 'string', doc: 'Shown when the list is empty. Say what is missing.' },
    },
  },

  Prose: {
    doc: 'A paragraph of plain text. No markup is interpreted.',
    props: {
      text: { kind: 'string', required: true, doc: 'The sentence to show.' },
      tone: { kind: 'string', oneOf: ['normal', 'muted', 'warning'], doc: 'How prominent.' },
    },
  },

  ActionButton: {
    doc: 'Starts a named action. The action must already exist in the action registry; a button cannot invent behaviour.',
    props: {
      label: { kind: 'string', required: true, doc: 'What pressing it does, as a verb.' },
      action: {
        kind: 'action',
        required: true,
        doc: 'Registered action id, e.g. "program.impact_brief".',
      },
      hint: { kind: 'string', doc: 'A quieter line under the label.' },
    },
  },

  ProofStatusStrip: {
    doc: 'Shows an eligibility or income verification band, good-through date, and receipt hash digest without raw bank or tax PII.',
    props: {
      label: {
        kind: 'string',
        required: true,
        doc: 'What verification is displayed, e.g. "Household income eligibility".',
      },
      status: {
        kind: 'string',
        required: true,
        oneOf: ['verified', 'expiring_soon', 'expired', 'pending_proof'],
        doc: 'Current verification proof status.',
      },
      band: {
        kind: 'binding',
        required: true,
        doc: 'Path in data to the non-PII eligibility or income band label, e.g. "50% AMI".',
      },
      goodThrough: {
        kind: 'binding',
        doc: 'Path in data to the verification good-through date.',
      },
      receiptHash: {
        kind: 'binding',
        doc: 'Path in data to the cryptographic verification receipt digest.',
      },
      accent: {
        kind: 'string',
        oneOf: [
          'programs',
          'financials',
          'campaigns',
          'events',
          'grants',
          'donors',
          'verification',
        ],
        doc: 'Workspace accent hue.',
      },
    },
  },

  ApprovalGateBanner: {
    doc: 'Shows a human approval gate with required approver role and dual-control state before sensitive writes or disbursements.',
    props: {
      title: {
        kind: 'string',
        required: true,
        doc: 'Gate heading, e.g. "Dual-control disbursement release".',
      },
      requiredRole: {
        kind: 'string',
        required: true,
        doc: 'Named human role required to approve, e.g. "Finance Director".',
      },
      dualControlState: {
        kind: 'string',
        required: true,
        oneOf: [
          'awaiting_first_approver',
          'awaiting_second_approver',
          'dual_approved',
          'proof_locked',
        ],
        doc: 'Current dual-control approval state.',
      },
      approvalsCount: {
        kind: 'binding',
        doc: 'Path in data to the recorded approvals count.',
      },
      requiredCount: {
        kind: 'binding',
        doc: 'Path in data to the required approvals count (e.g. 2).',
      },
      note: {
        kind: 'string',
        doc: 'Plain-text governance note under the gate banner.',
      },
      action: {
        kind: 'action',
        doc: 'Registered action id invoked when an approver acts.',
      },
      actionLabel: {
        kind: 'string',
        doc: 'Verb label for the optional action button.',
      },
    },
  },
} as const satisfies Record<string, CatalogEntry>;

export type CatalogComponentName = keyof typeof SURFACE_CATALOG;

export const CATALOG_COMPONENT_NAMES = Object.keys(SURFACE_CATALOG) as CatalogComponentName[];

export function isCatalogComponent(value: unknown): value is CatalogComponentName {
  return typeof value === 'string' && value in SURFACE_CATALOG;
}

/**
 * The catalog rendered as prompt text. Generated rather than hand-written, so
 * the instructions the model receives can never drift from the schema the
 * validator enforces. Drift between those two is the classic way a generator
 * starts emitting things that are rejected on arrival.
 */
export function catalogAsPromptSpec(): string {
  return CATALOG_COMPONENT_NAMES.map((name) => {
    const entry = SURFACE_CATALOG[name] as CatalogEntry;
    const props = Object.entries(entry.props)
      .map(([prop, spec]) => {
        const req = spec.required ? ' (required)' : '';
        const choices = spec.oneOf ? ` [${spec.oneOf.join(' | ')}]` : '';
        return `    ${prop}: ${spec.kind}${req}${choices} - ${spec.doc}`;
      })
      .join('\n');
    const holds = entry.container ? ' Holds other components.' : '';
    return `${name} - ${entry.doc}${holds}\n${props}`;
  }).join('\n\n');
}
