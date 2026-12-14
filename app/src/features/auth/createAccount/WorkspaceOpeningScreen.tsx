import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { LoadingState } from '@components/ui/LoadingState';
import styles from './createAccountDoors.module.css';

const LOADING_STAGES: readonly string[] = [
  'Verifying your organization and role',
  'Preparing your governed record',
  'Connecting Phil to your workspace',
];

export interface WorkspaceOpeningScreenProps {
  workspaceName: string;
  roleLabel?: string | null;
}

const WorkspaceOpeningScreen = ({ workspaceName, roleLabel }: WorkspaceOpeningScreenProps) => {
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    const firstTimer = window.setTimeout(() => setStageIndex(1), 420);
    const secondTimer = window.setTimeout(() => setStageIndex(2), 900);
    return () => {
      window.clearTimeout(firstTimer);
      window.clearTimeout(secondTimer);
    };
  }, []);

  return (
    <main className={styles.openingPage} aria-live="polite" data-testid="workspace-opening-screen">
      <div className={styles.openingCard}>
        <div className={styles.openingSpinnerWrap}>
          <LoadingState variant="spinner" size="md" style={{ padding: 0 }} />
        </div>
        <span className={styles.eyebrow}>Mind Light</span>
        <h1 className={styles.openingTitle}>Opening {workspaceName || 'your workspace'}</h1>
        {roleLabel ? <p className={styles.openingSubtitle}>Entering as {roleLabel}</p> : null}

        <ul className={styles.openingStages}>
          {LOADING_STAGES.map((label, idx) => {
            const isDone = idx < stageIndex;
            const isActive = idx === stageIndex;
            return (
              <li
                key={label}
                className={`${styles.openingStageItem} ${
                  isDone
                    ? styles.openingStageDone
                    : isActive
                      ? styles.openingStageActive
                      : styles.openingStagePending
                }`}
              >
                <span className={styles.openingStageDot} aria-hidden="true">
                  {isDone ? <Check size={12} strokeWidth={2.6} /> : null}
                </span>
                <span>{label}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
};

export default WorkspaceOpeningScreen;
