import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { workspaceColorById } from '@lib/workspaceVisualIdentity';
import { WorkspaceMark, type WorkspaceMarkSize } from './WorkspaceMark';

const ALL_SIZES: readonly WorkspaceMarkSize[] = [24, 28, 36, 44, 48];

describe('WorkspaceMark', () => {
  it('renders every supported size with morning workspace color variables', () => {
    const color = workspaceColorById('team');
    for (const size of ALL_SIZES) {
      const { container, unmount } = render(
        <WorkspaceMark iconId="school" colorId="team" size={size} />,
      );
      const tile = container.firstElementChild as HTMLElement;
      expect(tile).toHaveAttribute('data-size', String(size));
      expect(tile).toHaveAttribute('data-color', 'team');
      expect(tile).toHaveAttribute('aria-hidden', 'true');
      expect(tile.style.getPropertyValue('--v8r-accent')).toBe(color.morningHex);
      expect(tile.style.getPropertyValue('--v8r-accent-deep')).toBe(color.badgeHex);
      expect(tile.style.getPropertyValue('--sp-deep')).toBe(color.deepHex);
      expect(tile.querySelector('svg')).not.toBeNull();
      unmount();
    }
  });

  it('falls back gracefully for null or unknown icon and color ids and exposes title when set', () => {
    const fallback = workspaceColorById(null);
    const { container } = render(
      <WorkspaceMark iconId="unknown-icon" colorId={null} size={36} title="Custom mark" />,
    );
    const tile = container.firstElementChild as HTMLElement;
    expect(tile).toHaveAttribute('title', 'Custom mark');
    expect(tile).not.toHaveAttribute('aria-hidden');
    expect(tile.style.getPropertyValue('--v8r-accent')).toBe(fallback.morningHex);
  });
});
