import React from 'react';

import { RAIL_ITEMS, RAIL_TOOLS } from './demoData';
import type { DemoWorkspaceId } from './demoWorkspaceData';
import styles from './demoRail.module.css';

interface DemoRailProps {
  active: DemoWorkspaceId;
  onSelect: (id: DemoWorkspaceId) => void;
}

/**
 * The workspace rail, as the real one looks: a white org mark, the workspace
 * doors, the three tools, and the person. Labels appear when the rail opens on
 * hover or focus. Grants, Donors, Programs and Finance are live doors that
 * switch the plate; Home and the Giving Map are drawn but inert, because the
 * demo is the operating workspaces and those two are where a visitor would
 * leave them. Events is not on this rail on purpose: it is reserved for the
 * higher tiers and the homepage does not sell it.
 */
export default function DemoRail({ active, onSelect }: DemoRailProps): JSX.Element {
  return (
    <aside className={styles.rail} aria-label="Workspace navigation preview">
      <div className={styles.orgMark}>B</div>
      <div className={styles.orgName}>
        Bright Harbor
        <small>Youth Initiative</small>
      </div>
      {RAIL_ITEMS.map((item) => {
        const live = item.door !== undefined;
        const isActive = live && item.door === active;
        return (
          <button
            key={item.label}
            type="button"
            className={`${styles.railItem} ${isActive ? styles.railItemActive : ''}`}
            aria-label={item.label}
            aria-current={isActive ? 'page' : undefined}
            aria-disabled={live ? undefined : true}
            tabIndex={live ? 0 : -1}
            onClick={live ? () => onSelect(item.door as DemoWorkspaceId) : undefined}
          >
            <item.icon size={20} />
            <span>{item.label}</span>
          </button>
        );
      })}
      <div className={styles.railSpacer} />
      <div className={styles.railDivider} />
      {RAIL_TOOLS.map((item) => (
        <button
          key={item.label}
          type="button"
          className={styles.railItem}
          aria-label={item.label}
          tabIndex={-1}
        >
          <item.icon size={20} />
          <span>{item.label}</span>
        </button>
      ))}
      <div className={styles.person}>
        <span>CA</span>
        <div>
          <strong>Christina Alvarez</strong>
          <small>Executive Director</small>
        </div>
      </div>
    </aside>
  );
}
