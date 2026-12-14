import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Globe } from 'lucide-react';
import { MeetPhil } from './MeetPhil';
import { WorkspaceRoles } from './WorkspaceRoles';
import { AutonomyTasks } from './AutonomyTasks';
import { SourcedAnswer } from './SourcedAnswer';
import styles from './learnMore.module.css';

const SIGN_IN = '/login';
const GIVING_MAP = '/map';

/** Fades a section up once as it scrolls into view. Still under reduced motion. */
function Reveal({ children, label }: { children: ReactNode; label: string }): JSX.Element {
  const reduced = useReducedMotion() ?? false;
  // Reduced motion, or a browser with no IntersectionObserver, gets the
  // section still and in place rather than waiting on a scroll trigger.
  if (reduced || typeof IntersectionObserver === 'undefined') {
    return (
      <section aria-label={label} className={styles.section}>
        {children}
      </section>
    );
  }
  return (
    <motion.section
      aria-label={label}
      className={styles.section}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
    >
      {children}
    </motion.section>
  );
}

function Ctas(): JSX.Element {
  return (
    <div className={styles.actions}>
      <Link to={SIGN_IN} className={styles.primary} data-testid="learn-more-try-it">
        Try it <ArrowRight size={16} aria-hidden />
      </Link>
      <Link to={GIVING_MAP} className={styles.secondary}>
        <Globe size={16} strokeWidth={1.75} aria-hidden />
        Explore the giving map
      </Link>
    </div>
  );
}

/**
 * The public Learn more page about Phil and the workspace (/how-we-work). The
 * homepage's night scene continued: one idea per section, each one something a
 * visitor can touch. Every number on it is an example and says so.
 */
export function LearnMorePage(): JSX.Element {
  const reduced = useReducedMotion() ?? false;
  return (
    <div className={styles.page}>
      <motion.header
        className={styles.hero}
        initial={reduced ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      >
        <p className={styles.eyebrow}>Phil and the workspace</p>
        <h1 className={styles.headline}>
          Your data in one place. <span className={styles.accent}>Phil</span> does the work. You
          approve it.
        </h1>
        <p className={styles.lede}>
          Your finances, donors and programs live in one workspace. Phil reads them, does the
          busywork, and brings it back to you before anything goes out.
        </p>
        <Ctas />
      </motion.header>

      <Reveal label="Meet Phil">
        <div className={styles.split}>
          <div>
            <p className={styles.eyebrow}>Meet Phil</p>
            <h2 className={styles.sectionTitle}>
              Ask for the work. <span className={styles.accent}>Watch it get done.</span>
            </h2>
            <p className={styles.lede}>
              Phil works through your own records step by step, shows you each one, and stops with a
              draft for you to approve.
            </p>
          </div>
          <MeetPhil />
        </div>
      </Reveal>

      <Reveal label="One workspace, three tabs">
        <p className={styles.eyebrow}>One workspace</p>
        <h2 className={styles.sectionTitle}>
          Three tabs. <span className={styles.accent}>Opening on your role.</span>
        </h2>
        <p className={styles.lede}>
          Finances, Donors and Programs. Each person opens on the numbers their job runs on.
        </p>
        <WorkspaceRoles />
      </Reveal>

      <Reveal label="Tasks you choose">
        <p className={styles.eyebrow}>Your call</p>
        <h2 className={styles.sectionTitle}>
          Tasks you choose, <span className={styles.accent}>with the control you choose.</span>
        </h2>
        <AutonomyTasks />
      </Reveal>

      <Reveal label="Every answer shows its source">
        <div className={styles.split}>
          <div>
            <p className={styles.eyebrow}>Sources</p>
            <h2 className={styles.sectionTitle}>
              Every answer <span className={styles.accent}>shows its source.</span>
            </h2>
            <p className={styles.lede}>
              Each figure Phil gives you links back to the record it came from, so you can check it
              in one click.
            </p>
          </div>
          <SourcedAnswer />
        </div>
      </Reveal>

      <section className={styles.closing} aria-label="Get started">
        <h2 className={styles.sectionTitle}>
          See it with <span className={styles.accent}>your own data.</span>
        </h2>
        <p className={styles.lede}>Start with your organization and open the workspace.</p>
        <Ctas />
      </section>
    </div>
  );
}
