import { render } from '@testing-library/react';
import { List } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { workspaceColorById } from '@lib/workspaceVisualIdentity';
import { PackShapeCard, type PackShapeKind } from './PackShapeCard';

const ALL_KINDS: readonly PackShapeKind[] = [
  'funnel',
  'battery',
  'meters',
  'table',
  'bars',
  'sankey',
  'rings',
  'gantt',
  'area',
];

describe('PackShapeCard', () => {
  it('renders every kind in thumb variant as decorative with no numbers and accent token', () => {
    const indigo = workspaceColorById('team');
    for (const kind of ALL_KINDS) {
      const { container, unmount } = render(
        <PackShapeCard kind={kind} colorId="team" variant="thumb" />,
      );
      const root = container.firstElementChild as HTMLElement;
      expect(root).toHaveAttribute('aria-hidden', 'true');
      expect(root).toHaveAttribute('data-kind', kind);
      expect(root).toHaveAttribute('data-variant', 'thumb');
      expect(root.style.getPropertyValue('--v8r-accent')).toBe(indigo.morningHex);
      expect(root.textContent).toBe('');
      unmount();
    }
  });

  it('renders every kind in card variant with optional title, icon, and source label', () => {
    const amber = workspaceColorById('gold');
    for (const kind of ALL_KINDS) {
      const { container, unmount } = render(
        <PackShapeCard
          kind={kind}
          colorId="gold"
          variant="card"
          title="Landlords to call"
          sourceLabel="From your Landlords list"
          icon={List}
        />,
      );
      const root = container.firstElementChild as HTMLElement;
      expect(root).toHaveAttribute('aria-hidden', 'true');
      expect(root).toHaveAttribute('data-kind', kind);
      expect(root).toHaveAttribute('data-variant', 'card');
      expect(root.style.getPropertyValue('--sp-deep')).toBe(amber.deepHex);
      expect(root.textContent).toContain('Landlords to call');
      expect(root.textContent).toContain('From your Landlords list');
      expect(root.textContent).not.toMatch(/\d/);
      unmount();
    }
  });
});
