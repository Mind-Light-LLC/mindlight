import { describe, expect, it } from 'vitest';
import {
  pillButtonStyle,
  portalActionStyle,
  primaryActionStyle,
  workbenchStyles,
} from './programWorkbenchStyles';

describe('programWorkbenchStyles', () => {
  it('uses semantic theme variables and Programs teal washes across Morning and Evening scenes', () => {
    expect(workbenchStyles.root.color).toBe('var(--ml-color-text-primary)');
    expect(workbenchStyles.headerCard.background).toBe('var(--ml-color-surface-card)');
    expect(pillButtonStyle(true).border).toContain('#0d9488');
    expect(pillButtonStyle(false).background).toBe('transparent');
    expect(primaryActionStyle(false).opacity).toBe(1);
    expect(primaryActionStyle(true).opacity).toBe(0.55);
    expect(portalActionStyle().color).toBe('var(--ml-color-text-primary)');
  });
});
