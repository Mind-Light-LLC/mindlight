import { Link } from 'react-router';
import { workspaceAccent } from '@styles/palette';

import { ProductPage } from '../shared/ProductPageFrame';
import p from '../shared/productPage.module.css';
import DeadlineTimeline from './DeadlineTimeline';
import DraftWithSources from './DraftWithSources';
import FunderFit from './FunderFit';
import GrantsBoard from './GrantsBoard';

/** The public Grants page at /product/grants: the workspace, funder fit, the
 * deadline timeline, and a draft with its sources. */
const GrantsPage = () => (
  <ProductPage
    title="Grants"
    description="Find funders that fit, track deadlines, and draft applications from your own records. Phil reads the notice, fills in the requirements, and waits for your yes."
    path="/product/grants"
    accent={workspaceAccent.grants}
    closing={{
      heading: 'See it on your own grants.',
      body: 'Bring one NOFO. Phil reads it, fills in the requirements, and shows you the fit before you write a word.',
    }}
  >
    <section className={`${p.section} ${p.sectionFirst} ${p.hero}`} aria-labelledby="grants-title">
      <div className={p.stack} style={{ gap: 20 }}>
        <div className={p.eyebrow}>Workspace, Grants</div>
        <h1 id="grants-title" className={p.h1}>
          Every grant you are working, from first read to{' '}
          <span className={p.gradient}>hearing back</span>.
        </h1>
        <p className={p.lede}>
          Find funders that fit, track deadlines, and draft applications from your own records. Phil
          reads the notice, fills in the requirements, and waits for your yes before anything
          leaves.
        </p>
        <div className={p.row} style={{ gap: 18 }}>
          <Link to="/request-demo" className={p.primary}>
            Request a demo
          </Link>
          <a href="#draft" className={p.link}>
            See how a draft is written
          </a>
        </div>
        <p className={p.caption}>Illustrative workspace. Names and figures are examples.</p>
      </div>
      <GrantsBoard />
    </section>
    <FunderFit />
    <DeadlineTimeline />
    <DraftWithSources />
  </ProductPage>
);

export default GrantsPage;
