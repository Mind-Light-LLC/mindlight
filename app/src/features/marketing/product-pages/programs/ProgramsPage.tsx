import { Link } from 'react-router';
import { workspaceAccent } from '@styles/palette';

import { ProductPage } from '../shared/ProductPageFrame';
import p from '../shared/productPage.module.css';
import Enrolled from './Enrolled';
import FieldLog from './FieldLog';
import ProgramsBoard from './ProgramsBoard';

/** The public Programs page at /product/programs: the workspace, a delivery
 * logged from the field, and everyone enrolled by program. */
const ProgramsPage = () => (
  <ProductPage
    title="Programs"
    description="Set up the programs you run and see who each one serves. Log a delivery from a text or a photo, and keep people-served numbers current and honest."
    path="/product/programs"
    accent={workspaceAccent.programs}
    closing={{
      heading: 'See it on your own programs.',
      body: 'Start from a template or build one from scratch. Then send one text from the field and watch the number move.',
    }}
  >
    <section
      className={`${p.section} ${p.sectionFirst} ${p.hero}`}
      aria-labelledby="programs-title"
    >
      <div className={p.stack} style={{ gap: 20 }}>
        <div className={p.eyebrow}>Workspace, Programs</div>
        <h1 id="programs-title" className={p.h1}>
          Set up the programs you run and see{' '}
          <span className={p.gradient}>who each one serves</span>.
        </h1>
        <p className={p.lede}>
          The field, reporting itself. Log a delivery from a text or a photo, keep people-served
          numbers current and honest, and see the finances of every program beside the work.
        </p>
        <div className={p.row} style={{ gap: 18 }}>
          <Link to="/request-demo" className={p.primary}>
            Request a demo
          </Link>
          <a href="#field" className={p.link}>
            Preview a delivery entry
          </a>
        </div>
        <p className={p.caption}>Illustrative workspace. Names and figures are examples.</p>
      </div>
      <ProgramsBoard />
    </section>
    <FieldLog />
    <Enrolled />
  </ProductPage>
);

export default ProgramsPage;
