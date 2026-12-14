import { useEffect, useState } from 'react';

import { WorkspaceTitle } from '../shared/ProductPageFrame';
import { CheckIcon } from '../shared/icons';
import p from '../shared/productPage.module.css';
import { CASH_ROWS, DAYS_CASH, FINANCE_TABS, NEEDS_YOU, type FinanceTab } from './financesData';
import { Funds, MoneyIn, Reporting, Spending } from './financeTabBodies';
import s from './finances.module.css';

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts up to the days-cash figure on first paint; reduced motion lands at once. */
function useCountUp(target: number) {
  const [n, setN] = useState(() => (prefersReducedMotion() ? target : 0));
  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const id = setInterval(() => {
      setN((v) => {
        if (v + 4 >= target) {
          clearInterval(id);
          return target;
        }
        return v + 4;
      });
    }, 22);
    return () => clearInterval(id);
  }, [target]);
  return n;
}

const Overview = () => {
  const days = useCountUp(DAYS_CASH);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const left = NEEDS_YOU.filter((n) => !done[n]).length;
  return (
    <div className={s.overview}>
      <div className={s.fc}>
        <div className={p.caps}>Can we operate</div>
        <div className={s.bigRow}>
          <span className={s.big} data-testid="days-cash">
            {days}
          </span>
          <span className={s.bigLabel}>days cash</span>
        </div>
        <div className={s.band}>
          <span aria-hidden="true" />
          Below the 180 day guideline
        </div>
        <div className={p.caption}>Unrestricted cash against cash operating expense</div>
        <dl className={s.krows}>
          {CASH_ROWS.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={p.stack}>
        <div className={s.fc}>
          <div className={p.caps}>Needs you</div>
          {NEEDS_YOU.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={!!done[n]}
              className={done[n] ? `${s.need} ${s.needDone}` : s.need}
              onClick={() => setDone((d) => ({ ...d, [n]: !d[n] }))}
            >
              <span className={s.box} aria-hidden="true">
                <CheckIcon size={10} width={3.5} />
              </span>
              {n}
            </button>
          ))}
          <div className={p.caption}>
            {left === 0
              ? 'Nothing waiting on you.'
              : `${left} of ${NEEDS_YOU.length} waiting on you`}
          </div>
        </div>
        <div className={s.fc}>
          <div className={p.caps}>Money flow</div>
          <div className={s.flowCols}>
            <span>Where it came from</span>
            <span>What it may do</span>
            <span>Where it went</span>
          </div>
          <div className={s.flowVals}>
            <span>
              Grants $182K
              <br />
              Donations $137K
              <br />
              Events $41K
            </span>
            <span>
              Restricted $64K
              <br />
              Unrestricted $296K
            </span>
            <span>
              Programs $271K
              <br />
              Overhead $63K
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

const BODY: Record<FinanceTab, () => JSX.Element> = {
  Overview,
  'Money In': MoneyIn,
  Spending,
  Funds,
  Reporting,
};

/** The hero replica: the Finance workspace, every tab switchable. */
const FinanceWorkspace = () => {
  const [tab, setTab] = useState<FinanceTab>('Overview');
  const Body = BODY[tab];
  return (
    <div className={p.panel} aria-label="Finance workspace, illustrative">
      <WorkspaceTitle name="Finance" subtitle="Budgets, transactions, and financial health." />
      <div className={p.tabs} role="tablist" aria-label="Finance tabs">
        {FINANCE_TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={t === tab}
            className={t === tab ? `${p.tab} ${p.tabOn}` : p.tab}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div role="tabpanel" className={s.body}>
        <Body />
      </div>
    </div>
  );
};

export default FinanceWorkspace;
