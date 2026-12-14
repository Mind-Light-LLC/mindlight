import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MEMORY_PREVIEW_EXTRA_MODULES } from './memoryActionCardExtraFixtures';

describe('memoryActionCardExtraFixtures', () => {
  it('defines all 6 static org-record Memory preview modules and popups', () => {
    expect(MEMORY_PREVIEW_EXTRA_MODULES.map((m) => m.card.key)).toEqual([
      'yearly',
      'programs',
      'team',
      'funding',
      'stories',
      'rules',
    ]);
    for (const mod of MEMORY_PREVIEW_EXTRA_MODULES) {
      expect(mod.useCardState().status).toBe('ready');
      const Popup = mod.Popup;
      if (Popup) {
        const { unmount } = render(<Popup />);
        unmount();
      }
    }
  });
});
