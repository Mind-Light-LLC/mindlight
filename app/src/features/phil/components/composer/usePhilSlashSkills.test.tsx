import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import type { RefObject } from 'react';
import {
  usePhilSlashSkills,
  matchLeadingSlashSkillToken,
  type PhilSlashRoute,
} from './usePhilSlashSkills';

/**
 * Drives the hook with real `input` state (so `selectSkill` can splice text) and
 * a stub textarea ref that reports a caret at the end of the input.
 */
function useHarness(onSelectRoute?: (route: PhilSlashRoute | null) => void) {
  const [input, setInput] = useState('');
  const textareaRef = {
    current: {
      focus: () => {},
      setSelectionRange: () => {},
      get selectionStart() {
        return input.length;
      },
    },
  } as unknown as RefObject<HTMLTextAreaElement | null>;
  const slash = usePhilSlashSkills(input, setInput, textareaRef, onSelectRoute);
  return { input, setInput, slash };
}

describe('usePhilSlashSkills category slash surface', () => {
  it('surfaces /grants in the filtered menu and filters by query', () => {
    const { result } = renderHook(() => useHarness());
    act(() => result.current.slash.detectTrigger('/grants', 7));
    const ids = result.current.slash.filteredSkills.map((s) => s.id);
    expect(ids).toContain('grants');
    const grantsEntry = result.current.slash.filteredSkills.find((s) => s.id === 'grants');
    expect(grantsEntry?.label).toBe('Grants');
  });

  it('opens on a leading backslash and inserts the canonical /skill form', () => {
    const { result } = renderHook(() => useHarness());
    act(() => result.current.slash.detectTrigger('\\grants', 7));
    expect(result.current.slash.isOpen).toBe(true);
    const ids = result.current.slash.filteredSkills.map((s) => s.id);
    expect(ids).toContain('grants');
    act(() => result.current.slash.selectSkill('grants'));
    expect(result.current.input).toContain('/grants ');
    expect(result.current.input).not.toContain('\\');
  });

  it('does not open on a slash mid-prose', () => {
    const { result } = renderHook(() => useHarness());
    act(() => result.current.slash.detectTrigger('either/or', 9));
    expect(result.current.slash.isOpen).toBe(false);
  });

  it('emits the hard route AND inserts /grants text when the category is selected', () => {
    const onSelectRoute = vi.fn();
    const { result } = renderHook(() => useHarness(onSelectRoute));
    act(() => result.current.slash.detectTrigger('/', 1));
    act(() => result.current.slash.selectSkill('grants'));
    expect(onSelectRoute).toHaveBeenCalledWith({ modeKey: 'grants' });
    expect(result.current.input).toContain('/grants ');
  });

  it('emits null (text-only) for a non-category manifest selection', () => {
    const onSelectRoute = vi.fn();
    const { result } = renderHook(() => useHarness(onSelectRoute));
    act(() => result.current.slash.detectTrigger('/', 1));
    act(() => result.current.slash.selectSkill('grant_draft_builder'));
    expect(onSelectRoute).toHaveBeenCalledWith(null);
    expect(result.current.input).toContain('/grant_draft_builder ');
  });

  it('resolves a colliding id to the category route (dedup precedence)', () => {
    // `grants` exists as both a category command and a mode; the category entry
    // must win and hard-route. Selecting `grants` emits the category route.
    const onSelectRoute = vi.fn();
    const { result } = renderHook(() => useHarness(onSelectRoute));
    act(() => result.current.slash.detectTrigger('/', 1));
    act(() => result.current.slash.selectSkill('grants'));
    expect(onSelectRoute).toHaveBeenCalledWith({ modeKey: 'grants' });
    // The menu lists `grants` exactly once (deduped).
    act(() => result.current.slash.detectTrigger('/grants', 7));
    const grantsCount = result.current.slash.filteredSkills.filter((s) => s.id === 'grants').length;
    expect(grantsCount).toBe(1);
  });
});

describe('matchLeadingSlashSkillToken (gold token overlay)', () => {
  it('matches a known leading /skill token with offsets', () => {
    expect(matchLeadingSlashSkillToken('/grants find me youth funding')).toEqual({
      token: '/grants',
      skillId: 'grants',
      start: 0,
      end: 7,
    });
  });

  it('tolerates leading whitespace and a bare token with no body', () => {
    expect(matchLeadingSlashSkillToken('  /grants')).toMatchObject({ start: 2, end: 9 });
    expect(matchLeadingSlashSkillToken('/grants')).not.toBeNull();
  });

  it('stays plain for unknown ids, mid-prose slashes, and empty input', () => {
    expect(matchLeadingSlashSkillToken('/not-a-real-skill do things')).toBeNull();
    expect(matchLeadingSlashSkillToken('use and/or logic')).toBeNull();
    expect(matchLeadingSlashSkillToken('')).toBeNull();
  });

  it('does not match a partial id while the user is still typing', () => {
    expect(matchLeadingSlashSkillToken('/gra')).toBeNull();
  });
});
