import { afterEach, describe, expect, it } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSkillPaletteController } from './useSkillPaletteController';

function pressKey(key: string, init: KeyboardEventInit = {}, target?: EventTarget) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  if (target) {
    Object.defineProperty(event, 'target', { value: target, enumerable: true });
    target.dispatchEvent(event);
  } else {
    window.dispatchEvent(event);
  }
}

describe('useSkillPaletteController', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('opens on a bare "/" when not typing in a field', () => {
    const { result } = renderHook(() => useSkillPaletteController());
    expect(result.current.isOpen).toBe(false);
    act(() => pressKey('/'));
    expect(result.current.isOpen).toBe(true);
  });

  it('does NOT open on "/" while focus is in an input', () => {
    const { result } = renderHook(() => useSkillPaletteController());
    const input = document.createElement('input');
    document.body.appendChild(input);
    act(() => pressKey('/', {}, input));
    expect(result.current.isOpen).toBe(false);
  });

  it('toggles on cmd+k regardless of focus', () => {
    const { result } = renderHook(() => useSkillPaletteController());
    act(() => pressKey('k', { metaKey: true }));
    expect(result.current.isOpen).toBe(true);
    act(() => pressKey('k', { metaKey: true }));
    expect(result.current.isOpen).toBe(false);
  });

  it('opens on ctrl+k as well', () => {
    const { result } = renderHook(() => useSkillPaletteController());
    act(() => pressKey('k', { ctrlKey: true }));
    expect(result.current.isOpen).toBe(true);
  });

  it('close() closes the palette', () => {
    const { result } = renderHook(() => useSkillPaletteController());
    act(() => result.current.open());
    expect(result.current.isOpen).toBe(true);
    act(() => result.current.close());
    expect(result.current.isOpen).toBe(false);
  });

  it('moveActive wraps within [0, count)', () => {
    const { result } = renderHook(() => useSkillPaletteController());
    expect(result.current.activeIndex).toBe(0);
    act(() => result.current.moveActive(-1, 3)); // wrap to last
    expect(result.current.activeIndex).toBe(2);
    act(() => result.current.moveActive(1, 3)); // wrap to first
    expect(result.current.activeIndex).toBe(0);
    act(() => result.current.moveActive(1, 3));
    expect(result.current.activeIndex).toBe(1);
  });

  it('moveActive is a no-op when the list is empty', () => {
    const { result } = renderHook(() => useSkillPaletteController());
    act(() => result.current.moveActive(1, 0));
    expect(result.current.activeIndex).toBe(0);
  });
});
