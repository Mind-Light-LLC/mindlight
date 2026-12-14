import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TrailNode } from './TrailNode';
import type { TrailNodeModel } from '../types';

/**
 * TrailNode a11y and honest-framing checks. Rendered to static markup so the
 * test runs under the node environment (jsdom is blocked by the symlinked
 * node_modules in this worktree, see tests.md). The markup is asserted for the
 * button role, the selected/dimmed/unlinked treatment, and the badge slot.
 */

const baseNode: TrailNodeModel = {
  id: 'program:p1',
  sourceId: 'p1',
  lane: 'programs',
  kind: 'program',
  title: 'Tutoring',
  status: 'active',
  figureLabel: 'Budget 12,000',
  approximate: false,
  anchorDate: '2024-01-15',
  axisFraction: 0.2,
  unlinked: false,
};

const noop = () => {};

function render(node: TrailNodeModel, props: Partial<Parameters<typeof TrailNode>[0]> = {}) {
  return renderToStaticMarkup(
    <TrailNode
      node={node}
      accentColor="#22c55e"
      selected={false}
      lifted
      onHover={noop}
      onSelect={noop}
      {...props}
    />,
  );
}

describe('TrailNode', () => {
  it('renders as a button (keyboard reachable)', () => {
    const html = render(baseNode);
    expect(html).toContain('<button');
    expect(html).toContain('type="button"');
  });

  it('exposes its title and figure', () => {
    const html = render(baseNode);
    expect(html).toContain('Tutoring');
    expect(html).toContain('Budget 12,000');
  });

  it('marks the selected state with aria-pressed', () => {
    const html = render(baseNode, { selected: true });
    expect(html).toContain('aria-pressed="true"');
  });

  it('announces an unlinked node and does not rely on color alone', () => {
    const html = render({ ...baseNode, unlinked: true });
    expect(html).toContain('not yet connected to a program');
    expect(html).toContain('Not yet linked');
  });

  it('renders the trust badge slot when a verification level is present', () => {
    const html = render({ ...baseNode, verificationLevel: 'L3' });
    // TrustBadge renders role="status" with the level code and an accessible label.
    expect(html).toContain('Verification level L3');
  });

  it('omits the badge when no verification level is present', () => {
    const html = render(baseNode);
    expect(html).not.toContain('Verification level');
  });

  it('flags an approximate figure', () => {
    const html = render({ ...baseNode, approximate: true, figureLabel: '~600' });
    expect(html).toContain('approx');
  });
});
