/**
 * @module features/skills/components/SkillPaletteSearch
 *
 * The palette's search row: a labelled text input wired for the combobox
 * pattern (it owns focus, exposes the listbox via aria-controls, and points
 * aria-activedescendant at the active option). Arrow / Enter / Escape are
 * handled by the parent palette via onKeyDown so navigation stays centralized.
 */
import React from 'react';
import { Search } from 'lucide-react';
import { colors, radius, typography } from '@styles/tokens';

export interface SkillPaletteSearchProps {
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  inputRef: React.RefObject<HTMLInputElement>;
  listboxId: string;
  activeOptionId: string | null;
}

const SkillPaletteSearch: React.FC<SkillPaletteSearchProps> = ({
  value,
  onChange,
  onKeyDown,
  inputRef,
  listboxId,
  activeOptionId,
}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.6rem',
      padding: '0.85rem 1rem',
      borderBottom: `1px solid ${colors.overlay8}`,
    }}
  >
    <Search size={18} aria-hidden="true" color={colors.textTertiary} />
    <input
      ref={inputRef}
      type="text"
      role="combobox"
      aria-expanded="true"
      aria-controls={listboxId}
      aria-autocomplete="list"
      aria-activedescendant={activeOptionId ?? undefined}
      aria-label="Search skills"
      placeholder="Search skills, or type a command"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={onKeyDown}
      autoComplete="off"
      spellCheck={false}
      style={{
        flex: 1,
        minWidth: 0,
        border: 'none',
        outline: 'none',
        background: 'transparent',
        fontFamily: typography.family,
        fontSize: typography.lg,
        fontWeight: Number(typography.medium),
        color: colors.textPrimary,
      }}
    />
    <kbd
      aria-hidden="true"
      style={{
        fontSize: typography.xs,
        fontWeight: Number(typography.semibold),
        color: colors.textTertiary,
        background: colors.overlay4,
        border: `1px solid ${colors.overlay8}`,
        borderRadius: radius.sm,
        padding: '2px 6px',
        fontFamily: typography.familyMono,
      }}
    >
      Esc
    </kbd>
  </div>
);

SkillPaletteSearch.displayName = 'SkillPaletteSearch';

export default SkillPaletteSearch;
