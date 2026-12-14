import React, { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { resolveDisciplineCssVars, type WorkspaceStakeholderKind } from '@api';
import {
  TEST_ORG_DISCIPLINE_ITEMS,
  useTestOrgDisciplinePreview,
} from '@contexts/TestOrgDisciplinePreviewContext';
import * as philMod from '@features/phil';
import { useMlScene } from '@hooks/useMlScene';
import { getStakeholderHatDescriptor } from './v8StakeholderRailModel';
import styles from './testOrgDisciplineBar.module.css';

export interface TestOrgDisciplineBarProps {
  activeTab: string;
  nonprofitId: string | null;
  onOpenPhil: () => void;
}

const LISTBOX_ID = 'test-org-discipline-listbox';

export function TestOrgDisciplineBar({
  activeTab,
  nonprofitId,
  onOpenPhil,
}: TestOrgDisciplineBarProps): React.ReactElement | null {
  const preview = useTestOrgDisciplinePreview();
  const mlScene = useMlScene();
  const rootTab = activeTab.split(':')[0] || 'home';
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const hasBridge = 'useStakeholderPhilBridge' in philMod;
  if (hasBridge) {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- static export guard for partial unit test mocks
    philMod.useStakeholderPhilBridge({
      principalKind: preview.activeDiscipline,
      activeRoom: rootTab,
      nonprofitId,
      targetNonprofitId: nonprofitId,
    });
  }

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && wrapRef.current && !wrapRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onEscape);
    };
  }, [open]);

  if (!preview.enabled) return null;

  const currentItem =
    TEST_ORG_DISCIPLINE_ITEMS.find((item) => item.kind === preview.activeDiscipline) ??
    TEST_ORG_DISCIPLINE_ITEMS[0];
  const activeDescriptor = getStakeholderHatDescriptor(currentItem.kind);
  const ActiveIcon = activeDescriptor.Icon;

  const showCardControls = preview.activeDiscipline !== 'nonprofit' || preview.charityGridMode;
  const disciplineVars = resolveDisciplineCssVars(
    preview.activeDiscipline,
    mlScene,
  ) as React.CSSProperties;

  const handleSelect = (kind: WorkspaceStakeholderKind) => {
    preview.selectDiscipline(kind);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' && !open) {
      event.preventDefault();
      setOpen(true);
    }
  };

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      wrapRef.current?.querySelectorAll<HTMLButtonElement>('button[role="option"]') ?? [],
    );
    if (items.length === 0) return;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const idx = items.findIndex((item) => item === document.activeElement);
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = idx === -1 ? 0 : (idx + delta + items.length) % items.length;
      items[nextIdx]?.focus();
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  return (
    <section
      aria-label="Organization discipline switcher"
      data-testid="test-org-discipline-bar"
      data-active-discipline={preview.activeDiscipline}
      className={styles.barRoot}
      style={disciplineVars}
    >
      <div className={styles.leftCluster}>
        <div ref={wrapRef} className={styles.dropdownWrap}>
          <button
            ref={triggerRef}
            type="button"
            className={styles.trigger}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={open ? LISTBOX_ID : undefined}
            aria-label={`Workspace hat: ${currentItem.shortLabel}`}
            data-testid="test-org-discipline-trigger"
            onClick={() => setOpen((prev) => !prev)}
            onKeyDown={handleTriggerKeyDown}
          >
            <span className={styles.activeIconTile} data-testid="test-org-discipline-active-icon">
              <ActiveIcon size={14} aria-hidden="true" />
            </span>
            <span className={styles.triggerLabel} data-testid="test-org-discipline-active-label">
              {currentItem.shortLabel}
            </span>
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={styles.chevron}
              data-open={open ? 'true' : 'false'}
            />
          </button>

          {open ? (
            <div
              id={LISTBOX_ID}
              role="listbox"
              aria-label="Organization stakeholder hats"
              className={styles.menu}
              data-testid="test-org-discipline-menu"
              onKeyDown={handleMenuKeyDown}
            >
              <div className={styles.menuHeader}>Test org view</div>
              {TEST_ORG_DISCIPLINE_ITEMS.map((item) => {
                const isSelected = item.kind === preview.activeDiscipline;
                const itemDescriptor = getStakeholderHatDescriptor(item.kind);
                const ItemIcon = itemDescriptor.Icon;
                return (
                  <button
                    key={item.kind}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-active={isSelected ? 'true' : 'false'}
                    data-testid={`test-org-discipline-option-${item.kind}`}
                    className={styles.option}
                    title={item.fullLabel}
                    onClick={() => handleSelect(item.kind)}
                  >
                    <span className={styles.optionIcon}>
                      <ItemIcon size={14} aria-hidden="true" />
                    </span>
                    <span className={styles.optionBody}>
                      <span className={styles.optionLabel}>{item.shortLabel}</span>
                      <span className={styles.optionMeta}>{item.philBadge}</span>
                    </span>
                    {isSelected ? (
                      <Check size={14} className={styles.checkIcon} aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <span className={styles.agentBadge} data-testid="test-org-agent-role-badge">
          {currentItem.philBadge}
        </span>
      </div>

      <div className={styles.rightControls}>
        {preview.activeDiscipline === 'nonprofit' ? (
          <button
            type="button"
            data-testid="test-org-charity-mode-toggle"
            data-active={preview.charityGridMode ? 'true' : 'false'}
            className={styles.modeToggleBtn}
            onClick={() => preview.setCharityGridMode(!preview.charityGridMode)}
          >
            {preview.charityGridMode ? 'View: Action Cards' : 'View: Full Charity Tabs'}
          </button>
        ) : null}
        {showCardControls ? (
          <button
            type="button"
            data-testid="test-org-sample-data-toggle"
            data-active={preview.sampleDataEnabled ? 'true' : 'false'}
            className={styles.modeToggleBtn}
            onClick={() => preview.setSampleDataEnabled(!preview.sampleDataEnabled)}
          >
            {preview.sampleDataEnabled ? 'Cards: Populated' : 'Cards: Day-Zero'}
          </button>
        ) : null}
        <button
          type="button"
          className={styles.openPhilBtn}
          data-testid="test-org-open-phil-btn"
          onClick={onOpenPhil}
        >
          Open Phil
        </button>
      </div>
    </section>
  );
}
