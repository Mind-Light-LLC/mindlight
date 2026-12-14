import type { PhilGrantPlaybookRow } from '@api';
import { GRANT_WORKSPACE_TOKENS as T, grantsGlass } from '../../grantWorkspaceTokens';
import GrantGuideChapters from './GrantGuideChapters';
import { buildGrantGuide } from './grantGuideModel';
import styles from './grantGuide.module.css';

export interface PlaybookCardProps {
  playbook: PhilGrantPlaybookRow;
}

export default function PlaybookCard({ playbook }: PlaybookCardProps) {
  const guide = buildGrantGuide(playbook.slug, playbook.body);
  return (
    <article data-testid="playbook-card" className={styles.document} style={grantsGlass('surface')}>
      <header className={styles.documentHeader}>
        <h3 style={{ fontFamily: T.serif }}>{playbook.title}</h3>
        <span className={styles.version}>Version {playbook.version}</span>
      </header>
      {guide ? (
        <GrantGuideChapters guide={guide} />
      ) : (
        <p className={styles.sourceBody}>{playbook.body}</p>
      )}
      {guide && (
        <details className={styles.source}>
          <summary>Read the complete source</summary>
          <p className={styles.version}>
            {playbook.slug} · Version {playbook.version}
          </p>
          <pre className={styles.sourceBody}>{playbook.body}</pre>
        </details>
      )}
    </article>
  );
}
