import { Link } from 'react-router';
import { workspaceAccent } from '@styles/palette';

import { ProductPage } from '../shared/ProductPageFrame';
import p from '../shared/productPage.module.css';
import DonorDirectory from './DonorDirectory';
import DonorsToday from './DonorsToday';
import ThankYouVoice from './ThankYouVoice';

/** The public Donors page at /product/donors: the Today tab, the directory
 * with a full record, and a thank-you note in the org's own voice. */
const DonorsPage = () => (
  <ProductPage
    title="Donors"
    description="One record per donor with giving history, and thank-you notes in your own voice. Phil tells you who needs you this week and drafts the note; you read it and say yes."
    path="/product/donors"
    accent={workspaceAccent.donors}
    closing={{
      heading: 'See it on your own donors.',
      body: 'Upload one donation export. Phil groups the households, finds who needs a thank-you, and drafts the first three.',
    }}
  >
    <section className={`${p.section} ${p.sectionFirst} ${p.hero}`} aria-labelledby="donors-title">
      <div className={p.stack} style={{ gap: 20 }}>
        <div className={p.eyebrow}>Workspace, Donors</div>
        <h1 id="donors-title" className={p.h1}>
          One record per donor, with the whole <span className={p.gradient}>relationship</span> in
          it.
        </h1>
        <p className={p.lede}>
          One record per donor with giving history, and thank-you notes in your own voice. Each
          morning Phil tells you who needs you this week, and drafts the note. You read it and say
          yes.
        </p>
        <div className={p.row} style={{ gap: 18 }}>
          <Link to="/request-demo" className={p.primary}>
            Request a demo
          </Link>
          <a href="#voice" className={p.link}>
            Hear the voice
          </a>
        </div>
        <p className={p.caption}>
          Illustrative workspace. Names and figures are examples. Import and outreach actions are
          disabled in this preview.
        </p>
      </div>
      <DonorsToday />
    </section>
    <DonorDirectory />
    <ThankYouVoice />
  </ProductPage>
);

export default DonorsPage;
