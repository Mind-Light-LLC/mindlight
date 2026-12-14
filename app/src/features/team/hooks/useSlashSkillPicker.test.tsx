import { describe, expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { SkillEntry } from '@features/skills';

const entry = (name: string, label: string): SkillEntry => ({
  name,
  label,
  description: `${label} description.`,
  details: `${label} details.`,
  domain: 'grants',
  access: 'read',
  risk: 'read_only',
  inputs: [],
  actionName: null,
  searchText: `${label} ${name}`.toLowerCase(),
});

const CATALOG = [
  entry('list_open_grants', 'List Open Grants'),
  entry('donor_summary', 'Donor Summary'),
  entry('event_overview', 'Event Overview'),
];

vi.mock('@features/skills', () => ({
  useSkillCatalog: (query: string) => {
    const flat = CATALOG.filter((s) => s.searchText.includes(query.trim().toLowerCase()));
    return { groups: [], flat, totalAvailable: CATALOG.length };
  },
}));

// Import after the mock is registered.
import { useSlashSkillPicker, slashQueryFromDraft } from './useSlashSkillPicker';

const keyEvent = (key: string) => ({ key, preventDefault: vi.fn() });

describe('slashQueryFromDraft', () => {
  it('extracts the query for a leading slash', () => {
    expect(slashQueryFromDraft('/')).toBe('');
    expect(slashQueryFromDraft('/gra')).toBe('gra');
  });

  it('is null for ordinary prose and closed command tokens', () => {
    expect(slashQueryFromDraft('hello')).toBeNull();
    expect(slashQueryFromDraft('and/or')).toBeNull();
    expect(slashQueryFromDraft('/list stuff')).toBeNull();
    expect(slashQueryFromDraft('')).toBeNull();
  });
});

describe('useSlashSkillPicker', () => {
  it('stays closed for ordinary drafts', () => {
    const { result } = renderHook(() => useSlashSkillPicker({ onRun: vi.fn() }));
    act(() => result.current.handleTextChange('hello team'));
    expect(result.current.isOpen).toBe(false);
    expect(result.current.handleKeyDown(keyEvent('Enter'))).toBe(false);
  });

  it('opens on "/" with the full catalog and filters as the query narrows', () => {
    const { result } = renderHook(() => useSlashSkillPicker({ onRun: vi.fn() }));
    act(() => result.current.handleTextChange('/'));
    expect(result.current.isOpen).toBe(true);
    expect(result.current.skills).toHaveLength(3);

    act(() => result.current.handleTextChange('/donor'));
    expect(result.current.skills.map((s) => s.name)).toEqual(['donor_summary']);
  });

  it('navigates with arrows (wrapping) and runs the active skill on Enter', () => {
    const onRun = vi.fn();
    const { result } = renderHook(() => useSlashSkillPicker({ onRun }));
    act(() => result.current.handleTextChange('/'));

    act(() => {
      result.current.handleKeyDown(keyEvent('ArrowDown'));
    });
    expect(result.current.activeIndex).toBe(1);
    act(() => {
      result.current.handleKeyDown(keyEvent('ArrowUp'));
    });
    act(() => {
      result.current.handleKeyDown(keyEvent('ArrowUp'));
    });
    expect(result.current.activeIndex).toBe(2);

    let consumed = false;
    act(() => {
      consumed = result.current.handleKeyDown(keyEvent('Enter'));
    });
    expect(consumed).toBe(true);
    expect(onRun).toHaveBeenCalledWith(expect.objectContaining({ name: 'event_overview' }));
    expect(result.current.isOpen).toBe(false);
  });

  it('does not consume Enter when nothing matches, so the draft sends as text', () => {
    const onRun = vi.fn();
    const { result } = renderHook(() => useSlashSkillPicker({ onRun }));
    act(() => result.current.handleTextChange('/zzz'));
    expect(result.current.isOpen).toBe(false);
    expect(result.current.handleKeyDown(keyEvent('Enter'))).toBe(false);
    expect(onRun).not.toHaveBeenCalled();
  });

  it('dismisses on Escape and reopens on the next draft change', () => {
    const { result } = renderHook(() => useSlashSkillPicker({ onRun: vi.fn() }));
    act(() => result.current.handleTextChange('/'));
    expect(result.current.isOpen).toBe(true);

    act(() => {
      result.current.handleKeyDown(keyEvent('Escape'));
    });
    expect(result.current.isOpen).toBe(false);

    act(() => result.current.handleTextChange('/d'));
    expect(result.current.isOpen).toBe(true);
  });

  it('resets the active row when the query changes', () => {
    const { result } = renderHook(() => useSlashSkillPicker({ onRun: vi.fn() }));
    act(() => result.current.handleTextChange('/'));
    act(() => {
      result.current.handleKeyDown(keyEvent('ArrowDown'));
    });
    expect(result.current.activeIndex).toBe(1);

    act(() => result.current.handleTextChange('/e'));
    expect(result.current.activeIndex).toBe(0);
  });
});
