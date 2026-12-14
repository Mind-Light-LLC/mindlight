/**
 * @module features/team/hooks/useSlashSkillPicker
 *
 * Compose-bar state for the "/" skill picker in team chat: detects slash mode
 * from the draft text, filters the workspace skill catalog (via
 * `@features/skills` -> useSkillCatalog, plan and scope aware), and owns
 * keyboard navigation. Selection is delegated to the caller; this hook never
 * invokes a skill itself.
 *
 * Trigger convention matches the Phil composer: the picker only opens when "/"
 * is the first character of the draft, and a space closes the command token so
 * a slash inside prose never pops the menu.
 */
import { useCallback, useMemo, useState } from 'react';
import { useSkillCatalog } from '@features/skills';
import type { SkillEntry } from '@features/skills';

const MAX_VISIBLE_SKILLS = 8;

/** Extract the catalog query from a draft ("/gra" -> "gra"); null when not slash mode. */
export function slashQueryFromDraft(text: string): string | null {
  if (!text.startsWith('/')) return null;
  const query = text.slice(1);
  if (query.includes(' ')) return null;
  return query;
}

/** Minimal keyboard event shape so the hook is testable without React types. */
type PickerKeyEvent = { key: string; preventDefault: () => void };

export type SlashSkillPickerArgs = {
  /** Called with the picked skill; the caller clears the draft and runs it. */
  onRun: (skill: SkillEntry) => void;
};

export type SlashSkillPickerState = {
  isOpen: boolean;
  skills: SkillEntry[];
  activeIndex: number;
  setActiveIndex: (index: number) => void;
  select: (skill: SkillEntry) => void;
  /** Call from the input's onChange with the new draft text. */
  handleTextChange: (text: string) => void;
  /** Call first from the input's onKeyDown; true when the picker consumed the key. */
  handleKeyDown: (event: PickerKeyEvent) => boolean;
};

export function useSlashSkillPicker({ onRun }: SlashSkillPickerArgs): SlashSkillPickerState {
  const [query, setQuery] = useState<string | null>(null);
  const [rawActiveIndex, setRawActiveIndex] = useState(0);
  const { flat } = useSkillCatalog(query ?? '');

  const skills = useMemo(
    () => (query === null ? [] : flat.slice(0, MAX_VISIBLE_SKILLS)),
    [query, flat],
  );
  const isOpen = skills.length > 0;
  const activeIndex = Math.min(rawActiveIndex, Math.max(0, skills.length - 1));

  const handleTextChange = useCallback((text: string) => {
    const nextQuery = slashQueryFromDraft(text);
    setQuery((current) => {
      if (current !== nextQuery) setRawActiveIndex(0);
      return nextQuery;
    });
  }, []);

  const select = useCallback(
    (skill: SkillEntry) => {
      setQuery(null);
      onRun(skill);
    },
    [onRun],
  );

  const handleKeyDown = useCallback(
    (event: PickerKeyEvent): boolean => {
      if (query === null) return false;
      if (event.key === 'Escape') {
        event.preventDefault();
        setQuery(null);
        return true;
      }
      if (skills.length === 0) return false;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setRawActiveIndex((current) => (Math.min(current, skills.length - 1) + 1) % skills.length);
        return true;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setRawActiveIndex(
          (current) => (Math.min(current, skills.length - 1) - 1 + skills.length) % skills.length,
        );
        return true;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        select(skills[activeIndex]);
        return true;
      }
      return false;
    },
    [query, skills, activeIndex, select],
  );

  return {
    isOpen,
    skills,
    activeIndex,
    setActiveIndex: setRawActiveIndex,
    select,
    handleTextChange,
    handleKeyDown,
  };
}
