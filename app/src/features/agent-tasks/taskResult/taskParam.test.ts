import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { cleanTaskId, readTaskParam, stripTaskParam, useTaskParam } from './taskParam';

/** `?task=<id>`: only a real task id opens the view, and closing it strips only that param. */

const ID = '0b7c2c1e-5a3f-4d8e-9a51-2f6b8d1c4e7a';

function goTo(url: string): void {
  window.history.replaceState(null, '', url);
}

afterEach(() => goTo('/'));

describe('cleanTaskId', () => {
  it('accepts a task id, the agent run key, and mixed case', () => {
    expect(cleanTaskId(ID)).toBe(ID);
    expect(cleanTaskId(` agent:${ID} `)).toBe(ID);
    expect(cleanTaskId(ID.toUpperCase())).toBe(ID);
  });

  it('ignores anything that is not a task id', () => {
    expect(cleanTaskId(null)).toBeNull();
    expect(cleanTaskId(undefined)).toBeNull();
    expect(cleanTaskId('')).toBeNull();
    expect(cleanTaskId('wi-1')).toBeNull();
    expect(cleanTaskId(`${ID}' or 1=1`)).toBeNull();
  });
});

describe('readTaskParam and stripTaskParam', () => {
  it('reads the id from the URL', () => {
    goTo(`/dashboard?tab=home&task=${ID}`);
    expect(readTaskParam()).toBe(ID);
    goTo('/dashboard?tab=home&task=nope');
    expect(readTaskParam()).toBeNull();
  });

  it('removes only the task param and keeps the rest of the URL', () => {
    goTo(`/dashboard?tab=home&task=${ID}#board`);
    stripTaskParam();
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(
      '/dashboard?tab=home#board',
    );
    goTo(`/dashboard?task=${ID}`);
    stripTaskParam();
    expect(window.location.search).toBe('');
  });

  it('leaves a URL with no task param untouched', () => {
    goTo('/dashboard?tab=home');
    stripTaskParam();
    expect(window.location.search).toBe('?tab=home');
  });
});

describe('useTaskParam', () => {
  it('follows back and forward, and close clears both state and URL', () => {
    goTo('/dashboard?tab=home');
    const { result } = renderHook(() => useTaskParam());
    expect(result.current.taskId).toBeNull();

    act(() => {
      goTo(`/dashboard?tab=home&task=${ID}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.taskId).toBe(ID);

    act(() => result.current.close());
    expect(result.current.taskId).toBeNull();
    expect(window.location.search).toBe('?tab=home');
  });
});
