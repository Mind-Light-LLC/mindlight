import { describe, expect, it } from 'vitest';
import { CATALOG_COMPONENT_NAMES, catalogAsPromptSpec } from './catalog';
import { flattenFromRoot, parseSurfaceDescriptor, resolveBinding } from './descriptor';

const CANOPY = {
  root: 'p1',
  nodes: [
    {
      id: 'p1',
      component: 'Panel',
      props: { title: 'This season', accent: 'programs' },
      children: ['t1', 't2'],
    },
    {
      id: 't1',
      component: 'MetricTile',
      props: {
        label: 'Trees planted',
        value: 'metrics.trees',
        unit: 'trees',
        icon: 'sprout',
        accent: 'programs',
      },
    },
    {
      id: 't2',
      component: 'MetricTile',
      props: {
        label: 'Steward hours',
        value: 'metrics.hours',
        unit: 'hrs',
        icon: 'clock',
        accent: 'events',
      },
    },
  ],
  data: { metrics: { trees: 1284, hours: 2940 } },
};

describe('parseSurfaceDescriptor', () => {
  it('accepts a well-formed surface and keeps draw order from the root', () => {
    const result = parseSurfaceDescriptor(CANOPY);

    expect(result.ok).toBe(true);
    expect(flattenFromRoot(result.descriptor!).map((n) => n.id)).toEqual(['p1', 't1', 't2']);
  });

  it('rejects a component that is not in the catalog', () => {
    // The ceiling is the catalog. A model asking for something we never built
    // must fail loudly, not render an empty box.
    const result = parseSurfaceDescriptor({
      root: 'a',
      nodes: [{ id: 'a', component: 'ScriptEmbed', props: {} }],
    });

    expect(result.ok).toBe(false);
    expect(result.issues[0].message).toContain('not in the catalog');
  });

  it('drops an undeclared prop instead of passing it to a renderer', () => {
    // This is the injection guard: the arrangement survives, the behaviour does not.
    const result = parseSurfaceDescriptor({
      root: 'a',
      nodes: [
        {
          id: 'a',
          component: 'Prose',
          props: {
            text: 'Hello',
            onClick: 'fetch("https://evil.example")',
            dangerouslySetInnerHTML: '<script>x</script>',
          },
        },
      ],
    });

    expect(result.ok).toBe(true);
    expect(Object.keys(result.descriptor!.nodes[0].props)).toEqual(['text']);
    expect(result.droppedProps).toEqual(
      expect.arrayContaining(['Prose.onClick', 'Prose.dangerouslySetInnerHTML']),
    );
  });

  it('requires a unit on a metric, because a bare number is not a measurement', () => {
    const result = parseSurfaceDescriptor({
      root: 'a',
      nodes: [
        {
          id: 'a',
          component: 'MetricTile',
          props: { label: 'Trees', value: 'metrics.trees', icon: 'sprout' },
        },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.message.includes('needs unit'))).toBe(true);
  });

  it('rejects a value outside a prop enum', () => {
    const result = parseSurfaceDescriptor({
      root: 'a',
      nodes: [
        {
          id: 'a',
          component: 'MetricTile',
          props: {
            label: 'Trees',
            value: 'metrics.trees',
            unit: 'trees',
            icon: 'nuclear-reactor',
          },
        },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.message.includes('must be one of'))).toBe(true);
  });

  it('prunes a child id that does not resolve', () => {
    const result = parseSurfaceDescriptor({
      root: 'p',
      nodes: [{ id: 'p', component: 'Stack', props: {}, children: ['ghost'] }],
    });

    expect(result.ok).toBe(true);
    expect(result.descriptor!.nodes[0].children).toEqual([]);
  });

  it('refuses nodes that contain each other', () => {
    // A renderer walking a cycle never terminates, so this is refused rather
    // than guarded at every downstream walk.
    const result = parseSurfaceDescriptor({
      root: 'a',
      nodes: [
        { id: 'a', component: 'Stack', props: {}, children: ['b'] },
        { id: 'b', component: 'Stack', props: {}, children: ['a'] },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.message.includes('contain each other'))).toBe(true);
  });

  it('rejects a duplicate node id', () => {
    const result = parseSurfaceDescriptor({
      root: 'a',
      nodes: [
        { id: 'a', component: 'Stack', props: {} },
        { id: 'a', component: 'Stack', props: {} },
      ],
    });

    expect(result.ok).toBe(false);
    expect(result.issues.some((i) => i.message.includes('Duplicate node id'))).toBe(true);
  });

  it('refuses a leaf that claims children', () => {
    const result = parseSurfaceDescriptor({
      root: 'a',
      nodes: [
        { id: 'a', component: 'Prose', props: { text: 'x' }, children: ['b'] },
        { id: 'b', component: 'Prose', props: { text: 'y' } },
      ],
    });

    // Prose is not a container, so its children are ignored entirely.
    expect(result.ok).toBe(true);
    expect(result.descriptor!.nodes[0].children).toEqual([]);
  });
});

describe('resolveBinding', () => {
  it('reads a dotted path out of the data block', () => {
    expect(resolveBinding(CANOPY.data, 'metrics.trees')).toBe(1284);
  });

  it('returns undefined for a path that is not there, rather than throwing', () => {
    // A surface generated in March must survive August's data losing a key.
    expect(resolveBinding(CANOPY.data, 'metrics.cost_per_tree')).toBeUndefined();
    expect(resolveBinding(CANOPY.data, 'nothing.at.all')).toBeUndefined();
  });
});

describe('catalogAsPromptSpec', () => {
  it('describes every catalog component, so prompt and validator cannot drift', () => {
    const spec = catalogAsPromptSpec();
    for (const name of CATALOG_COMPONENT_NAMES) {
      expect(spec).toContain(name);
    }
  });

  it('states which props are required', () => {
    expect(catalogAsPromptSpec()).toContain('unit: string (required)');
    expect(catalogAsPromptSpec()).toContain('ProofStatusStrip');
    expect(catalogAsPromptSpec()).toContain('ApprovalGateBanner');
  });
});

describe('safety-net surface components', () => {
  it('validates ProofStatusStrip and ApprovalGateBanner and drops undeclared handlers', () => {
    const result = parseSurfaceDescriptor({
      root: 's',
      nodes: [
        { id: 's', component: 'Stack', props: { gap: 'normal' }, children: ['proof', 'gate'] },
        {
          id: 'proof',
          component: 'ProofStatusStrip',
          props: {
            label: 'Household income eligibility',
            status: 'verified',
            band: 'proof.band',
            goodThrough: 'proof.goodThrough',
            receiptHash: 'proof.receiptHash',
            rawBankAccount: '0123456789',
          },
        },
        {
          id: 'gate',
          component: 'ApprovalGateBanner',
          props: {
            title: 'Dual-control disbursement release',
            requiredRole: 'Finance Director',
            dualControlState: 'awaiting_second_approver',
            approvalsCount: 'gate.approvals',
            requiredCount: 'gate.required',
            action: 'financial-funds',
            actionLabel: 'Review disbursement',
          },
        },
      ],
      data: {
        proof: {
          band: '50% AMI',
          goodThrough: '2027-03-31',
          receiptHash: 'sha256:8f3c42a109e7b2d411ab9087654321fedcba0987654321ab12cd34ef56ab9b10',
        },
        gate: { approvals: 1, required: 2 },
      },
    });

    expect(result.ok).toBe(true);
    expect(result.droppedProps).toContain('ProofStatusStrip.rawBankAccount');
    expect(flattenFromRoot(result.descriptor!).map((n) => n.id)).toEqual(['s', 'proof', 'gate']);
  });

  it('rejects unknown status or dualControlState enum values', () => {
    const badProof = parseSurfaceDescriptor({
      root: 'p',
      nodes: [
        {
          id: 'p',
          component: 'ProofStatusStrip',
          props: { label: 'Eligibility', status: 'bypassed', band: 'proof.band' },
        },
      ],
    });
    expect(badProof.ok).toBe(false);

    const badGate = parseSurfaceDescriptor({
      root: 'g',
      nodes: [
        {
          id: 'g',
          component: 'ApprovalGateBanner',
          props: {
            title: 'Disbursement',
            requiredRole: 'Finance Director',
            dualControlState: 'auto_released',
          },
        },
      ],
    });
    expect(badGate.ok).toBe(false);
  });
});
