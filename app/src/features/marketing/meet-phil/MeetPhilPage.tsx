/** The public Meet Phil page at /meet-phil: three mockup sections and a closing call. */
import { Link } from 'react-router';

import PageMeta from '@components/ui/PageMeta';
import MeetPhilHero from './MeetPhilHero';
import ApprovalLine from './ApprovalLine';
import MondayCompare from './MondayCompare';
import s from './meetPhil.module.css';

const MeetPhilPage = () => (
  <main className={s.page}>
    <PageMeta
      title="Meet Phil"
      description="Phil works inside your Mind Light workspace. He reads your grants, donors, programs and finances, answers with sources, and drafts the next step. Nothing is sent or changed until you say yes."
      path="/meet-phil"
      type="page"
    />
    <MeetPhilHero />
    <ApprovalLine />
    <MondayCompare />
    <section className={`${s.section} ${s.cta}`} aria-label="Get started">
      <Link to="/" className={s.primary}>
        See it on your own organization
      </Link>
      <Link to="/security" className={s.secondary}>
        How we keep your data safe
      </Link>
    </section>
  </main>
);

export default MeetPhilPage;
