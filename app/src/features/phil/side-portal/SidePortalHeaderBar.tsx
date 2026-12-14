/**
 * Tab strip and chrome controls header for WorkspaceSidePortal.
 * Keeps WorkspaceSidePortal well below the 300-line modularity budget.
 * No em dashes.
 */
import React from 'react';
import { Maximize2, Minimize2, PanelRightClose, Plus, Sparkles, Terminal, X } from 'lucide-react';
import { sidePortalStyles } from './sidePortalStyles';
import type { SidePortalTab } from './sidePortalTypes';

export interface SidePortalHeaderBarProps {
  allTabs: readonly SidePortalTab[];
  activeTabId: string;
  wide: boolean;
  onSelectTab: (tabId: string) => void;
  onCloseExtraTab: (tabId: string) => void;
  onToggleWide: () => void;
  onCollapseOrClose: () => void;
}

export function SidePortalHeaderBar({
  allTabs,
  activeTabId,
  wide,
  onSelectTab,
  onCloseExtraTab,
  onToggleWide,
  onCollapseOrClose,
}: SidePortalHeaderBarProps) {
  return (
    <header style={sidePortalStyles.tabHeader}>
      <div style={sidePortalStyles.tabList} role="tablist" aria-label="Side Portal tabs">
        {allTabs.map((tab) => {
          const selected = tab.id === activeTabId;
          const closable = tab.kind === 'artifact' || tab.kind === 'live_draft';
          return (
            <div key={tab.id} style={{ display: 'inline-flex', alignItems: 'center' }}>
              <button
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onSelectTab(tab.id)}
                style={sidePortalStyles.tabButton(selected)}
              >
                {tab.kind === 'launcher' ? <Plus size={12} aria-hidden="true" /> : null}
                {tab.kind === 'run_log' ? <Terminal size={12} aria-hidden="true" /> : null}
                {tab.kind === 'live_draft' ? <Sparkles size={12} aria-hidden="true" /> : null}
                <span>{tab.label}</span>
              </button>
              {closable ? (
                <button
                  type="button"
                  data-testid={`side-portal-close-tab-${tab.id}`}
                  style={sidePortalStyles.tabCloseButton}
                  onClick={() => onCloseExtraTab(tab.id)}
                  aria-label={`Close ${tab.label} tab`}
                  title={`Close ${tab.label} tab`}
                >
                  <X size={11} />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      <div style={sidePortalStyles.chromeControls}>
        <button
          type="button"
          data-testid="side-portal-width-toggle"
          style={sidePortalStyles.iconButton}
          onClick={onToggleWide}
          title={wide ? 'Standard width (540px)' : 'Wide clarity mode (760px)'}
          aria-label={wide ? 'Standard width' : 'Wide clarity mode'}
        >
          {wide ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>
        <button
          type="button"
          data-testid="side-portal-collapse"
          style={sidePortalStyles.iconButton}
          onClick={onCollapseOrClose}
          title="Collapse Side Portal (Cmd+.)"
          aria-label="Collapse Side Portal"
        >
          <PanelRightClose size={14} />
        </button>
        <button
          type="button"
          data-testid="side-portal-close"
          style={sidePortalStyles.iconButton}
          onClick={onCollapseOrClose}
          title="Close Side Portal"
          aria-label="Close Side Portal"
        >
          <X size={14} />
        </button>
      </div>
    </header>
  );
}
