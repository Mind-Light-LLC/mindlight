import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { claimRailOverlay, useRailOverlayClaim } from './railOverlayClaim';

const ATTRIBUTE = 'data-ml-rail-overlay';
const marked = (): boolean => document.documentElement.hasAttribute(ATTRIBUTE);

describe('railOverlayClaim', () => {
  afterEach(() => document.documentElement.removeAttribute(ATTRIBUTE));

  it('marks the document until the claim is given back', () => {
    const release = claimRailOverlay();
    expect(document.documentElement.getAttribute(ATTRIBUTE)).toBe('true');
    release();
    expect(marked()).toBe(false);
  });

  it('keeps the mark while any claim is held, and a second release is a no-op', () => {
    const menu = claimRailOverlay();
    const chats = claimRailOverlay();
    menu();
    menu();
    expect(marked()).toBe(true);
    chats();
    expect(marked()).toBe(false);
  });

  it('holds a claim for exactly as long as open is true', () => {
    const { rerender, unmount } = renderHook(({ open }) => useRailOverlayClaim(open), {
      initialProps: { open: false },
    });
    expect(marked()).toBe(false);
    rerender({ open: true });
    expect(marked()).toBe(true);
    rerender({ open: false });
    expect(marked()).toBe(false);
    rerender({ open: true });
    unmount();
    expect(marked()).toBe(false);
  });
});
