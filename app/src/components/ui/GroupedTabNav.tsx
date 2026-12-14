import React from 'react';
import { motion } from 'framer-motion';
import { colors, glass } from '@styles/tokens';
import { UtilityTooltip } from '@components/ui/glass';
import { TabChildButton, TabGroupButton, type TabGroup } from '@components/ui/GroupedTabNavButtons';

export interface GroupedTabNavProps {
  groups: TabGroup[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  badges?: Record<string, number>;
  /** Badge counts on primary category buttons (e.g. General Chat group). */
  groupBadges?: Record<string, number>;
  locks?: Record<string, string>;
  onLockedClick?: (lockLabel: string) => void;
  variant?: 'default' | 'glass';
  glassAccent?: string;
  /** Tighter spacing below nav when content should sit flush (e.g. full-height team chat). */
  compact?: boolean;
}

/**
 * GroupedTabNav — Reusable hierarchical tab navigation.
 *
 * @param {Array} groups         – Array of { id, label, icon, color, children: [{ id, label, icon }] }
 * @param {string} activeTab     – Currently active child tab ID
 * @param {Function} onTabChange – Called with child tab ID when user clicks
 * @param {Object} [badges]      – Optional { [childTabId]: number } for badge counts
 * @param {Object} [locks]       – Optional { [childTabId]: 'PRO' | 'VERIFIED' } for locked tabs
 * @param {Function} [onLockedClick] – Called with lock label when a locked tab is clicked
 * @param {'default'|'glass'} [variant] – `glass` = light glassmorphic row (Financial Management)
 * @param {string} [glassAccent] – Active border / dot color when `variant="glass"` (defaults to financial emerald)
 */

// Precompute lookup: child tab → group id
const buildGroupLookup = (groups: TabGroup[]): Record<string, string> => {
  const map: Record<string, string> = {};
  groups.forEach((g) =>
    g.children.forEach((c) => {
      map[c.id] = g.id;
    }),
  );
  return map;
};

/**
 * Arrow keys move between the tabs of ONE row and activate the one they land
 * on; Home and End jump to the ends. Focus roves: only the active tab is in
 * the Tab order (tabIndex 0), so a keyboard user crosses the whole nav in one
 * Tab press and walks it with arrows, which is the WAI-ARIA tabs pattern.
 * Until 2026-09-02 this nav, the primary navigation of ten workspaces, had
 * no roles, no aria-selected and no key handling at all (DR-010).
 */
function rovingTabKeyDown(event: React.KeyboardEvent<HTMLDivElement>): void {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  if (tabs.length === 0) return;
  const current = tabs.findIndex((tab) => tab === document.activeElement);
  let next = current;
  if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = tabs.length - 1;
  else if (event.key === 'ArrowRight') next = (current + 1 + tabs.length) % tabs.length;
  else next = (current - 1 + tabs.length) % tabs.length;
  event.preventDefault();
  tabs[next].focus();
  tabs[next].click();
}

function GroupedTabNav({
  groups,
  activeTab,
  onTabChange,
  badges = {},
  groupBadges = {},
  locks = {},
  onLockedClick,
  variant = 'default',
  glassAccent = colors.financialManagementAccent,
  compact = false,
}: GroupedTabNavProps) {
  const tabToGroup = React.useMemo(() => buildGroupLookup(groups), [groups]);
  const activeGroupId = tabToGroup[activeTab] || groups[0]?.id;
  const activeGroup = groups.find((g) => g.id === activeGroupId);
  const isGlass = variant === 'glass';
  /**
   * Scopes every layoutId to THIS nav instance. layoutIds are global to the
   * nearest LayoutGroup, so two mounted navs sharing an id would fly their
   * active indicators across the screen at each other.
   */
  const navId = React.useId();

  /** Glass variant rides the workspace glass kit tokens (chrome tier = primary nav row). */
  const primaryRowStyle: React.CSSProperties = isGlass
    ? {
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.5rem',
        padding: '0.4rem',
        background: glass.chrome.bg,
        borderRadius: '16px',
        border: glass.chrome.border,
        boxShadow: `${glass.chrome.innerHighlight}, ${glass.chrome.shadow}`,
        backdropFilter: glass.chrome.blur,
        WebkitBackdropFilter: glass.chrome.blur,
      }
    : {
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.5rem',
        padding: '0.4rem',
        background: 'var(--ml-color-surface-card, #fff)',
        borderRadius: '16px',
        border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
      };

  /** Sub-tab shell sits a tier below the primary row (surface tier). */
  const subRowShellStyle: React.CSSProperties = isGlass
    ? {
        display: 'flex',
        gap: '0.4rem',
        padding: '0.35rem',
        background: glass.surface.bg,
        borderRadius: '12px',
        border: glass.surface.border,
        boxShadow: glass.surface.innerHighlight,
        backdropFilter: glass.surface.blur,
        WebkitBackdropFilter: glass.surface.blur,
      }
    : {
        display: 'flex',
        gap: '0.4rem',
        padding: '0.35rem',
        background: 'rgba(0,0,0,0.02)',
        borderRadius: '12px',
        border: '1px solid rgba(0,0,0,0.03)',
      };

  const handleGroupClick = (group: TabGroup) => {
    if (group.id === activeGroupId) return;
    // Find first unlocked child
    const firstUnlocked = group.children.find((c) => !locks[c.id]);
    onTabChange((firstUnlocked || group.children[0]).id);
  };

  const showSubTabs = activeGroup && activeGroup.children.length > 1;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0',
        marginBottom: compact ? 0 : '2rem',
      }}
    >
      {/* ── Primary category row ─────────────────────────────── */}
      <div
        role="tablist"
        aria-label="Sections"
        onKeyDown={rovingTabKeyDown}
        style={primaryRowStyle}
        data-testid="grouped-tab-nav-primary-row"
      >
        {groups.map((group) => (
          <TabGroupButton
            key={group.id}
            group={group}
            isActive={activeGroupId === group.id}
            isGlass={isGlass}
            rowAccent={isGlass ? glassAccent : group.color}
            badgeCount={groupBadges[group.id] || 0}
            navId={navId}
            onClick={() => handleGroupClick(group)}
          />
        ))}
      </div>

      {/* ── Sub-tab row ───────────────────────────────────────── */}
      {/* Height is reserved only while the ACTIVE group actually shows
          sub-tabs; a single-child group (e.g. Team's Staffing, Donors' Today)
          must not sit on a phantom empty row. The transition keeps the
          content below sliding smoothly instead of jumping when the row
          appears or collapses on group switch. */}
      <div
        data-testid="grouped-tab-nav-sub-row-slot"
        style={{
          minHeight: showSubTabs ? '2.6rem' : '0',
          marginTop: showSubTabs ? '0.5rem' : '0',
          // Keep overflow visible so a collapsing row cannot trap an exit
          // animation (AnimatePresence mode="wait" previously left the old
          // group's pills mounted when the exit never finished).
          overflow: 'visible',
          transition: 'min-height 0.18s ease, margin-top 0.18s ease',
        }}
      >
        {/*
          No AnimatePresence here. mode="wait" + shared layoutIds on the
          sub-pills could leave the outgoing row mounted forever after a
          multi-child → multi-child group switch (Donors People → Outreach),
          so the primary accent updated while Directory/Segments/Commitments
          stayed on screen. Keyed enter animation is enough.
        */}
        {showSubTabs && activeGroup ? (
          <motion.div
            key={activeGroupId}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            <div
              role="tablist"
              aria-label={`${activeGroup.label} sections`}
              onKeyDown={rovingTabKeyDown}
              style={subRowShellStyle}
              data-testid="grouped-tab-nav-sub-row"
            >
              {activeGroup.children.map((child) => {
                const lockLabel = locks[child.id];
                const childButton = (
                  <TabChildButton
                    child={child}
                    isActive={activeTab === child.id}
                    isGlass={isGlass}
                    lockLabel={lockLabel}
                    badgeCount={badges[child.id] || 0}
                    subAccent={isGlass ? glassAccent : activeGroup.color}
                    navId={navId}
                    onClick={() => {
                      if (lockLabel && onLockedClick) {
                        onLockedClick(lockLabel);
                      } else {
                        onTabChange(child.id);
                      }
                    }}
                  />
                );

                // Tooltip wraps the same button without intercepting the
                // locked-click path; children without utility render as before.
                return child.utility ? (
                  <UtilityTooltip key={child.id} content={child.utility} side="bottom">
                    {childButton}
                  </UtilityTooltip>
                ) : (
                  <React.Fragment key={child.id}>{childButton}</React.Fragment>
                );
              })}
            </div>
          </motion.div>
        ) : null}
      </div>
    </div>
  );
}

export default GroupedTabNav;
