import { useState } from 'react';

import { GIFTS, INBOX_ITEMS, MATCHING_COUNT, type FinanceView } from './demoData';
import { DEFAULT_TABS, type DemoWorkspaceId } from './demoWorkspaceData';

export interface DemoState {
  /** Which workspace door on the rail is open. */
  workspace: DemoWorkspaceId;
  setWorkspace: (id: DemoWorkspaceId) => void;
  /** Active tab in the current non-finance workspace, remembered per door. */
  tab: string;
  setTab: (id: string) => void;
  activeView: FinanceView;
  setActiveView: (view: FinanceView) => void;
  philOpen: boolean;
  togglePhil: () => void;
  approved: ReadonlySet<string>;
  approve: (id: string) => void;
  receipts: ReadonlySet<string>;
  sendReceipt: (id: string) => void;
  packetReviewed: boolean;
  markPacketReviewed: () => void;
  /** Row actions completed in Grants, Donors and Programs, by row id. */
  completed: ReadonlySet<string>;
  complete: (id: string) => void;
  /** Staged matches still waiting on a person. */
  remainingApprovals: number;
  /** Gifts whose thank-you has not gone out yet. */
  pendingReceipts: number;
  /** Everything on the Overview "Needs you" card, as one number. */
  needsYou: number;
  /** Board packet readiness, in percent. */
  packetProgress: number;
}

const withId = (prev: ReadonlySet<string>, id: string): ReadonlySet<string> => {
  const next = new Set(prev);
  next.add(id);
  return next;
};

/**
 * One shared state for the whole demo. Approving a match in the Spending inbox
 * or in the Phil panel changes the same set, so the inbox count, the Overview
 * needs-you count and the Phil capsule all move together, and the inbox ends in
 * an honest empty state rather than a number that never reaches zero. The other
 * workspaces share one `completed` set the same way: a thank-you approved from
 * the Phil dock is the same thank-you the Donors Today tab shows as queued.
 */
export function useDemoState(
  initialView: FinanceView,
  initialPhilOpen: boolean,
  initialWorkspace: DemoWorkspaceId = 'financials',
): DemoState {
  const [workspace, setWorkspace] = useState<DemoWorkspaceId>(initialWorkspace);
  const [tabs, setTabs] = useState<Record<DemoWorkspaceId, string>>(DEFAULT_TABS);
  const [activeView, setActiveView] = useState<FinanceView>(initialView);
  const [philOpen, setPhilOpen] = useState(initialPhilOpen);
  const [approved, setApproved] = useState<ReadonlySet<string>>(() => new Set());
  const [receipts, setReceipts] = useState<ReadonlySet<string>>(
    () => new Set(GIFTS.filter((g) => g.receiptSent).map((g) => g.id)),
  );
  const [packetReviewed, setPacketReviewed] = useState(false);
  const [completed, setCompleted] = useState<ReadonlySet<string>>(() => new Set());

  const remainingApprovals = INBOX_ITEMS.filter((item) => !approved.has(item.id)).length;
  const pendingReceipts = GIFTS.filter((g) => !receipts.has(g.id)).length;
  const needsYou = remainingApprovals + MATCHING_COUNT + pendingReceipts + (packetReviewed ? 0 : 1);

  return {
    workspace,
    setWorkspace,
    tab: tabs[workspace],
    setTab: (id) => setTabs((prev) => ({ ...prev, [workspace]: id })),
    activeView,
    setActiveView,
    philOpen,
    togglePhil: () => setPhilOpen((open) => !open),
    approved,
    approve: (id) => setApproved((prev) => withId(prev, id)),
    receipts,
    sendReceipt: (id) => setReceipts((prev) => withId(prev, id)),
    packetReviewed,
    markPacketReviewed: () => setPacketReviewed(true),
    completed,
    complete: (id) => setCompleted((prev) => withId(prev, id)),
    remainingApprovals,
    pendingReceipts,
    needsYou,
    packetProgress: packetReviewed ? 100 : 92,
  };
}
