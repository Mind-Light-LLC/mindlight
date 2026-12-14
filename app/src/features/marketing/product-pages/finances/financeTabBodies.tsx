/* The Money In, Spending, Funds and Reporting tab bodies of the Finance
   workspace replica; Overview lives with the shell in FinanceWorkspace.tsx. */
import { PhilLine } from '../shared/ProductPageFrame';
import p from '../shared/productPage.module.css';
import { EXPENSES, FUNDS, GIFTS } from './financesData';
import s from './finances.module.css';

const Tiles = ({ items }: { items: [string, string][] }) => (
  <div className={s.tiles}>
    {items.map(([l, v]) => (
      <div key={l} className={s.tile}>
        <div className={s.tileLabel}>{l}</div>
        <div className={s.tileValue}>{v}</div>
      </div>
    ))}
  </div>
);

export const MoneyIn = () => (
  <>
    <div className={s.h3}>Money arriving</div>
    <Tiles
      items={[
        ['Donations, year to date', '$137,420'],
        ['Recurring, monthly', '$4,150'],
        ['Unique donors', '612'],
        ['Pending', '$8,900'],
      ]}
    />
    <table className={s.table}>
      <thead>
        <tr>
          <th>Donor</th>
          <th>Source</th>
          <th>Date</th>
          <th>Type</th>
          <th>Amount</th>
        </tr>
      </thead>
      <tbody>
        {GIFTS.map((g) => (
          <tr key={g.donor}>
            <td className={s.strong}>{g.donor}</td>
            <td className={s.muted}>{g.source}</td>
            <td>{g.date}</td>
            <td className={s.muted}>{g.type}</td>
            <td className={s.strong}>{g.amount}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <div className={p.row}>
      <span className={p.caption}>Where money comes in:</span>
      {['Record a check', 'Record a DAF grant', 'Online giving', 'Grants'].map((b) => (
        <button key={b} type="button" className={p.ghost}>
          {b}
        </button>
      ))}
    </div>
  </>
);

export const Spending = () => (
  <>
    <Tiles
      items={[
        ['Month Spend', '$31,300'],
        ['Pending Bills', '$6,420'],
        ['Program Ratio', '78%'],
      ]}
    />
    <div className={p.row}>
      {['Inbox', 'Vendors', 'Overhead', 'Requests'].map((seg, i) => (
        <button
          key={seg}
          type="button"
          aria-pressed={i === 0}
          className={i === 0 ? `${p.pill} ${p.pillOn}` : p.pill}
        >
          {seg}
        </button>
      ))}
    </div>
    <table className={s.table}>
      <tbody>
        {EXPENSES.map((x) => (
          <tr key={x.vendor}>
            <td className={s.strong}>{x.vendor}</td>
            <td className={s.muted}>{x.program}</td>
            <td className={s.strong}>{x.amount}</td>
            <td className={x.state === 'Coded' ? s.coded : s.flagged}>{x.state}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <PhilLine>38 of 42 August expenses coded, 4 flagged for you.</PhilLine>
  </>
);

export const Funds = () => (
  <>
    <div className={s.between}>
      <div className={s.h3}>Fund Balances</div>
      <button type="button" className={p.ghost}>
        Add Fund
      </button>
    </div>
    <table className={s.table}>
      <thead>
        <tr>
          <th>Fund</th>
          <th>Links</th>
          <th>In</th>
          <th>Out</th>
          <th>Remaining</th>
        </tr>
      </thead>
      <tbody>
        {FUNDS.map((f) => (
          <tr key={f.name}>
            <td className={s.strong}>{f.name}</td>
            <td className={s.muted}>{f.links}</td>
            <td>{f.moneyIn}</td>
            <td>{f.moneyOut}</td>
            <td className={s.strong}>{f.remaining}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <div className={p.caps}>Restriction by named fund</div>
    <Tiles
      items={[
        ['Without donor restrictions', '$148,400'],
        ['With restrictions, temporary', '$52,000'],
        ['With restrictions, permanent', '$12,000'],
      ]}
    />
  </>
);

export const Reporting = () => (
  <>
    <div className={p.row}>
      {['Tax & 990', 'Prepare', 'Reports', 'Audit trail'].map((seg) => (
        <button
          key={seg}
          type="button"
          aria-pressed={seg === 'Prepare'}
          className={seg === 'Prepare' ? `${p.pill} ${p.pillOn}` : p.pill}
        >
          {seg}
        </button>
      ))}
    </div>
    <div className={s.h3}>Prepare a report</div>
    <div className={p.caps}>For the board</div>
    <div className={p.row}>
      {['Board package', 'Budget vs Actual', 'Restricted funds', 'Grant pipeline status'].map(
        (b) => (
          <button key={b} type="button" className={p.ghost}>
            {b}
          </button>
        ),
      )}
    </div>
    <div className={p.caps}>For donors</div>
    <div className={p.row}>
      <button type="button" className={p.ghost}>
        Donor relations report
      </button>
    </div>
    <div className={p.caps}>For the IRS and auditors</div>
    <div className={p.row}>
      <button type="button" className={p.ghost}>
        Tax summary
      </button>
    </div>
    <PhilLine>
      Every report says its sources, its formula, its known gaps and its as-of date.
    </PhilLine>
  </>
);
