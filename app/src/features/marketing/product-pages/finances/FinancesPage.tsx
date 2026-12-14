import { Link } from 'react-router';
import { workspaceAccent } from '@styles/palette';

import { ProductPage } from '../shared/ProductPageFrame';
import p from '../shared/productPage.module.css';
import FinanceWorkspace from './FinanceWorkspace';
import MoneyFlow from './MoneyFlow';
import PrepareReport from './PrepareReport';

/** The public Finances page at /product/finances: the workspace with every
 * tab, the money flow, and a report prepared from the same ledger. */
const FinancesPage = () => (
  <ProductPage
    title="Finances"
    description="See where your finances stand, what needs a decision, and what is ready to report. Every dollar lands somewhere real, tagged to the program that raised it, on one audit-ready trail."
    path="/product/finances"
    accent={workspaceAccent.financials}
    closing={{
      heading: 'See it on your own books.',
      body: 'Connect the bank or upload a statement. Phil codes the month, and the board package is ready to read.',
    }}
  >
    <section
      className={`${p.section} ${p.sectionFirst} ${p.hero}`}
      aria-labelledby="finances-title"
    >
      <div className={p.stack} style={{ gap: 20 }}>
        <div className={p.eyebrow}>Workspace, Finances</div>
        <h1 id="finances-title" className={p.h1}>
          See where your finances stand, and what is{' '}
          <span className={p.gradient}>ready to report</span>.
        </h1>
        <p className={p.lede}>
          See where your finances stand, what needs a decision, and what is ready to report. Every
          dollar lands somewhere real, tagged to the program that raised it, on one audit-ready
          trail.
        </p>
        <div className={p.row} style={{ gap: 18 }}>
          <Link to="/request-demo" className={p.primary}>
            Request a demo
          </Link>
          <a href="#report" className={p.link}>
            Prepare a board package
          </a>
        </div>
        <p className={p.caption}>Illustrative workspace. Names and figures are examples.</p>
      </div>
      <FinanceWorkspace />
    </section>
    <MoneyFlow />
    <PrepareReport />
  </ProductPage>
);

export default FinancesPage;
