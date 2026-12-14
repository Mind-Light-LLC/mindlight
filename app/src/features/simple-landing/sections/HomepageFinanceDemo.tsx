import React from 'react';
import { Check } from 'lucide-react';

import { DEMO_SECTION_ID } from './demoAnchor';
import styles from './homepageFinanceDemo.module.css';
import { INBOX_ITEMS, VIEWS, type FinanceView } from './homepage-finance-demo/demoData';
import { WORKSPACES, type DemoWorkspaceId } from './homepage-finance-demo/demoWorkspaceData';
import DemoRail from './homepage-finance-demo/DemoRail';
import FluidBackdrop from './homepage-finance-demo/FluidBackdrop';
import { FundsPanel, ReportingPanel } from './homepage-finance-demo/FundsReportingPanels';
import { MoneyInPanel, SpendingPanel } from './homepage-finance-demo/LedgerPanels';
import OverviewPanel from './homepage-finance-demo/OverviewPanel';
import PhilDock, { type StagedItem } from './homepage-finance-demo/PhilDock';
import WorkspaceBody from './homepage-finance-demo/WorkspacePanels';
import { useDemoState, type DemoState } from './homepage-finance-demo/useDemoState';

export interface HomepageFinanceDemoProps {
  initialView?: FinanceView;
  initialPhilOpen?: boolean;
  initialWorkspace?: DemoWorkspaceId;
}

/** The populated body of whichever Finance primary is active. */
function FinancePanel({ demo }: { demo: DemoState }): JSX.Element {
  switch (demo.activeView) {
    case 'money-in':
      return <MoneyInPanel receipts={demo.receipts} sendReceipt={demo.sendReceipt} />;
    case 'spending':
      return (
        <SpendingPanel
          approved={demo.approved}
          approve={demo.approve}
          remainingApprovals={demo.remainingApprovals}
        />
      );
    case 'funds':
      return <FundsPanel />;
    case 'reporting':
      return (
        <ReportingPanel
          packetReviewed={demo.packetReviewed}
          packetProgress={demo.packetProgress}
          markPacketReviewed={demo.markPacketReviewed}
        />
      );
    default:
      return (
        <OverviewPanel
          remainingApprovals={demo.remainingApprovals}
          pendingReceipts={demo.pendingReceipts}
          needsYou={demo.needsYou}
          packetReviewed={demo.packetReviewed}
          setActiveView={demo.setActiveView}
        />
      );
  }
}

/** What Phil has staged in the open workspace, read from the same state the body uses. */
function stagedFor(demo: DemoState): readonly StagedItem[] {
  if (demo.workspace === 'financials') {
    return INBOX_ITEMS.filter((item) => !demo.approved.has(item.id)).map((item) => ({
      id: item.id,
      title: `${item.vendor} · ${item.amount}`,
      detail: item.detail,
      approveLabel: `Approve ${item.vendor} match`,
    }));
  }
  return WORKSPACES[demo.workspace].staged.filter((item) => !demo.completed.has(item.id));
}

/**
 * The homepage workspace stage: the real workspace, populated for a fictional
 * organization, filling one screen straight after the hero, that a visitor can
 * work rather than watch. Grants, Donors, Programs and Finance are live doors
 * on the rail. There is no copy around the frame on purpose; the frame is the
 * argument. The heading survives for assistive tech and the hero cue.
 */
export default function HomepageFinanceDemo({
  initialView = 'overview',
  initialPhilOpen = false,
  initialWorkspace = 'financials',
}: HomepageFinanceDemoProps): JSX.Element {
  const demo = useDemoState(initialView, initialPhilOpen, initialWorkspace);
  const workspace = WORKSPACES[demo.workspace];
  const finance = demo.workspace === 'financials';
  const tabs = finance ? VIEWS : workspace.tabs;
  const activeTab = finance ? demo.activeView : demo.tab;
  const selectTab = (id: string) =>
    finance ? demo.setActiveView(id as FinanceView) : demo.setTab(id);
  const activeIcon = tabs.find((tab) => tab.id === activeTab)?.icon ?? tabs[0].icon;
  const staged = stagedFor(demo);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? tabs.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    selectTab(tabs[nextIndex].id);
    const buttons =
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons?.[nextIndex]?.focus();
  };

  const accent = {
    '--demo-accent': workspace.accent.accent,
    '--demo-accent-ink': workspace.accent.ink,
    '--demo-accent-soft': workspace.accent.soft,
    '--demo-accent-line': workspace.accent.line,
  } as React.CSSProperties;

  return (
    <section id={DEMO_SECTION_ID} className={styles.section} aria-labelledby="finance-demo-title">
      <FluidBackdrop />
      <div className={styles.grain} aria-hidden="true" />
      <h2 id="finance-demo-title" className={styles.srOnly}>
        See the whole organization before the next question arrives.
      </h2>

      <div className={styles.frame} style={accent}>
        <DemoRail active={demo.workspace} onSelect={demo.setWorkspace} />

        <div className={styles.workspace}>
          <div className={styles.plate}>
            <div className={styles.workspaceHeader}>
              <div className={styles.titleBlock}>
                <h3>{workspace.title}</h3>
                <p>{workspace.subtitle}</p>
              </div>
              <div className={styles.headerMeta}>
                <span className={styles.demoLabel}>Interactive demonstration</span>
                <span className={styles.demoLabel}>Illustrative demo data</span>
                <span className={styles.synced}>
                  <Check size={14} /> Updated today
                </span>
              </div>
            </div>

            <div className={styles.tabs} role="tablist" aria-label={`${workspace.title} views`}>
              {tabs.map((tab, index) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    tabIndex={activeTab === tab.id ? 0 : -1}
                    className={activeTab === tab.id ? styles.activeTab : undefined}
                    onClick={() => selectTab(tab.id)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                  >
                    <Icon size={15} /> {tab.label}
                  </button>
                );
              })}
            </div>

            <div className={styles.content} role="tabpanel" aria-live="polite">
              {finance ? (
                <FinancePanel demo={demo} />
              ) : (
                <WorkspaceBody
                  panels={workspace.panels[demo.tab] ?? []}
                  icon={activeIcon}
                  completed={demo.completed}
                  complete={demo.complete}
                />
              )}
            </div>
          </div>

          <PhilDock
            philOpen={demo.philOpen}
            togglePhil={demo.togglePhil}
            items={staged}
            approve={finance ? demo.approve : demo.complete}
            lead={workspace.lead}
            emptyLead={workspace.emptyLead}
          />
        </div>
      </div>
    </section>
  );
}
