import React from 'react';
import {
  ArrowUpRight,
  BarChart3,
  CircleDollarSign,
  Clock,
  FileCheck2,
  ReceiptText,
  ShieldCheck,
} from 'lucide-react';

import { money, type FinanceView } from './demoData';
import MoneyFlowFigure from './MoneyFlowFigure';
import type { DemoState } from './useDemoState';
import styles from './panels.module.css';

type OverviewPanelProps = Pick<
  DemoState,
  'remainingApprovals' | 'pendingReceipts' | 'needsYou' | 'packetReviewed' | 'setActiveView'
>;

/**
 * The Overview primary: can we operate, the money flow, and what needs a
 * person. Every number on the needs-you card comes from the shared demo state,
 * so clearing the inbox in Spending is visible here without a reload.
 */
export default function OverviewPanel({
  remainingApprovals,
  pendingReceipts,
  needsYou,
  packetReviewed,
  setActiveView,
}: OverviewPanelProps): JSX.Element {
  return (
    <div className={styles.overviewStack}>
      <article className={`${styles.card} ${styles.cardPad}`}>
        <div className={styles.cardHeading}>
          <span className={styles.cardIcon}>
            <Clock size={14} />
          </span>
          <h4>Can we operate</h4>
          <span className={styles.cardMeta}>Live from linked accounts</span>
        </div>
        <div className={styles.operateGrid}>
          <div>
            <p className={styles.operateLabel}>Available to operate</p>
            <p className={styles.operateFigure}>{money(190200)}</p>
            <p className={styles.operateRunway}>8.4 months runway at current burn</p>
            <p className={styles.operateNote}>
              Restricted dollars are held out of this figure automatically, so a grant meant for
              youth housing never reads as rent money.
            </p>
          </div>
          <div className={styles.operateRows}>
            <div className={styles.operateRow}>
              <span>Cash and equivalents</span>
              <span>{money(286400)}</span>
            </div>
            <div className={styles.operateRow}>
              <span>Less donor restricted</span>
              <span className={styles.rowWarn}>-{money(96200)}</span>
            </div>
            <div className={styles.operateRow}>
              <span>Available to operate</span>
              <span className={styles.rowGood}>{money(190200)}</span>
            </div>
            <div className={styles.operateRow}>
              <span>Cash burn, monthly</span>
              <span>{money(22600)}</span>
            </div>
          </div>
        </div>
      </article>

      <div className={styles.twoCol}>
        <article className={`${styles.card} ${styles.cardPad}`}>
          <div className={styles.cardHeading}>
            <span className={styles.cardIcon}>
              <BarChart3 size={14} />
            </span>
            <h4>Money flow</h4>
            <span className={styles.cardMeta}>Click any band to open its workplace</span>
          </div>
          <div className={styles.flowWrap}>
            <MoneyFlowFigure onOpen={setActiveView} />
            <p className={styles.flowSummary}>
              $184K arrived this quarter across 3 channels. $22K of spending is still waiting on
              coding, which is why the inbox below exists.
            </p>
          </div>
        </article>

        <article className={`${styles.card} ${styles.cardPad}`}>
          <div className={styles.cardHeading}>
            <span className={styles.cardIcon}>
              <ShieldCheck size={14} />
            </span>
            <h4>Needs you</h4>
            <span className={styles.warnPill}>{needsYou} open</span>
          </div>
          <div className={styles.needsList}>
            <NeedsButton icon={ReceiptText} door="spending" onOpen={setActiveView}>
              <strong>Confirm {remainingApprovals} expense matches</strong>
              <small>Phil matched 18 of 25 recent charges</small>
            </NeedsButton>
            <NeedsButton icon={FileCheck2} door="reporting" onOpen={setActiveView}>
              <strong>Approve board packet</strong>
              <small>{packetReviewed ? 'Reviewed today' : 'Draft prepared by Phil today'}</small>
            </NeedsButton>
            <NeedsButton icon={CircleDollarSign} door="money-in" onOpen={setActiveView}>
              <strong>
                {pendingReceipts === 0
                  ? 'All receipts sent'
                  : `Send ${pendingReceipts} gift receipt`}
              </strong>
              <small>Acknowledgement goes out with no ask attached</small>
            </NeedsButton>
          </div>
        </article>
      </div>
    </div>
  );
}

interface NeedsButtonProps {
  icon: React.ComponentType<{ size?: number | string }>;
  door: FinanceView;
  onOpen: (view: FinanceView) => void;
  children: React.ReactNode;
}

function NeedsButton({ icon: Icon, door, onOpen, children }: NeedsButtonProps): JSX.Element {
  return (
    <button type="button" className={styles.needsBtn} onClick={() => onOpen(door)}>
      <Icon size={16} />
      <span>{children}</span>
      <ArrowUpRight size={15} className={styles.needsGo} />
    </button>
  );
}
