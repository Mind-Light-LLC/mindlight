/**
 * @module features/skills/SkillPalette
 *
 * The slash-skill command palette: a global, searchable command surface opened
 * by `/` or cmd+k. It lists the workspace skills (capabilities) derived from the
 * generated registry catalog, grouped by domain, with a risk indicator on
 * writes. Selecting a read skill routes to the relevant view or Phil; a write
 * skill drafts a phil_work_items approval through the existing governance path.
 *
 * The conversational path is unchanged; this is the discoverable power-user
 * surface mounted in the workspace shell.
 *
 * Aesthetic: the shared `Modal` primitive + `@styles/tokens`. It does NOT import
 * the discovery map glass system. Accessibility: `/` and cmd+k open, Escape
 * closes (Modal), arrow-key navigation, focus trap + return focus (Modal),
 * combobox/listbox semantics, AA contrast, reduced-motion honored.
 */
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useToast } from '@components/ui/Toast';
import { Modal } from '@components/ui';
import { colors, typography } from '@styles/tokens';
import { useSkillCatalog } from './hooks/useSkillCatalog';
import { useSkillPaletteController } from './hooks/useSkillPaletteController';
import { invokeSkill } from './runtime/skillInvocation';
import SkillPaletteSearch from './components/SkillPaletteSearch';
import SkillGroup from './components/SkillGroup';
import type { SkillEntry } from './types';

export interface SkillPaletteProps {
  /** Current nonprofit id (null disables write drafts). */
  nonprofitId: string | null;
  /** Authenticated user id for audit context, or null. */
  userId: string | null;
}

const SkillPalette: React.FC<SkillPaletteProps> = ({ nonprofitId, userId }) => {
  const controller = useSkillPaletteController();
  const toast = useToast();
  const { isOpen, close, activeIndex, setActiveIndex, moveActive, resetActive } = controller;
  const [query, setQuery] = useState('');
  const { groups, flat, totalAvailable } = useSkillCatalog(query);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const optionIdPrefix = useId();

  // Reset query + active row each time the palette opens.
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      resetActive();
    }
  }, [isOpen, resetActive]);

  // Keep the active row within bounds as results change.
  useEffect(() => {
    if (activeIndex > flat.length - 1) setActiveIndex(Math.max(0, flat.length - 1));
  }, [flat.length, activeIndex, setActiveIndex]);

  const runSkill = useCallback(
    async (skill: SkillEntry) => {
      close();
      const result = await invokeSkill(skill, { nonprofitId, userId });
      if (result.kind === 'work_item_draft') {
        if (result.success) toast.success(result.message);
        else toast.error(result.message);
      } else if (result.kind === 'unavailable') {
        toast.info(result.message);
      }
    },
    [close, nonprofitId, userId, toast],
  );

  const onSearchKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        moveActive(1, flat.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        moveActive(-1, flat.length);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const skill = flat[activeIndex];
        if (skill) void runSkill(skill);
      }
    },
    [moveActive, flat, activeIndex, runSkill],
  );

  const onQueryChange = useCallback(
    (value: string) => {
      setQuery(value);
      resetActive();
    },
    [resetActive],
  );

  // Precompute each group's offset into the flattened list for active tracking.
  const groupOffsets = useMemo(() => {
    const offsets: number[] = [];
    let running = 0;
    for (const group of groups) {
      offsets.push(running);
      running += group.skills.length;
    }
    return offsets;
  }, [groups]);

  const activeOptionId = flat.length > 0 ? `${optionIdPrefix}-${activeIndex}` : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      size="md"
      initialFocusRef={inputRef as React.RefObject<HTMLElement>}
      aria-label="Skill command palette"
    >
      <SkillPaletteSearch
        value={query}
        onChange={onQueryChange}
        onKeyDown={onSearchKeyDown}
        inputRef={inputRef}
        listboxId={listboxId}
        activeOptionId={activeOptionId}
      />
      <Modal.Body padding="sm">
        <div
          id={listboxId}
          role="listbox"
          aria-label="Skills"
          style={{ maxHeight: '52vh', overflowY: 'auto' }}
        >
          {flat.length === 0 ? (
            <p
              style={{
                margin: 0,
                padding: '1.5rem 0.75rem',
                textAlign: 'center',
                fontSize: typography.sm,
                color: colors.textTertiary,
              }}
            >
              {totalAvailable === 0
                ? 'No skills are available for this workspace yet.'
                : 'No skills match your search.'}
            </p>
          ) : (
            groups.map((group, groupIndex) => (
              <SkillGroup
                key={group.domain}
                group={group}
                flatOffset={groupOffsets[groupIndex]}
                activeIndex={activeIndex}
                optionIdPrefix={optionIdPrefix}
                onSelect={(skill) => void runSkill(skill)}
                onHoverIndex={setActiveIndex}
              />
            ))
          )}
        </div>
      </Modal.Body>
    </Modal>
  );
};

SkillPalette.displayName = 'SkillPalette';

export default SkillPalette;
