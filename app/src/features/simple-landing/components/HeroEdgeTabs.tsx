import { ChevronRight, Sparkles } from 'lucide-react';
import { Link } from 'react-router';

import { WORKSPACE_SIGN_IN_PATH, type HeroDoor } from '../hooks/useHeroDoorSwipe';
import styles from './heroDoors.module.css';

/**
 * The horizontal workspace door made visible: a slim glass tab at the right
 * middle of the hero. Labels show from 1024px; below that the tab is a glyph
 * handle and the aria-label carries the name. `onOpen` plays the same
 * slide-away transition as the gesture.
 */
export function HeroEdgeTabs({ onOpen }: { onOpen: (door: HeroDoor) => void }): JSX.Element {
  return (
    <nav aria-label="Homepage doors">
      <button
        type="button"
        className={`${styles.edgeTab} ${styles.edgeTabRight}`}
        aria-label="Sign in to your workspace"
        data-testid="landing-edge-tab-workspace"
        onClick={() => onOpen('workspace')}
      >
        <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
        <span className={styles.edgeLabel}>Workspace</span>
      </button>
    </nav>
  );
}

/**
 * The workspace door in pill form. An anchor so cmd-click and middle-click
 * keep working; it navigates in place to sign-in.
 */
export function WorkspaceCta(): JSX.Element {
  return (
    <Link
      to={WORKSPACE_SIGN_IN_PATH}
      className={styles.workspacePill}
      aria-label="Sign in to your workspace"
      data-testid="landing-workspace-cta"
    >
      <Sparkles size={16} strokeWidth={1.75} aria-hidden />
      Sign in to your workspace
    </Link>
  );
}
