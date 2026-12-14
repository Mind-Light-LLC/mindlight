import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { memberTasksApi } from '@api';
import { firstSentence } from '../firstSentence';
import styles from './today.module.css';

export interface TrailTeammateTasksProps {
  nonprofitId: string;
  /** Reports the teammate-task count, so the Phil orb can turn amber. */
  onCountChange?: (count: number) => void;
}

interface TeammateTaskRow {
  id: string;
  title: string;
  subtitle: string | null;
}

/**
 * The teammate-task half of the merged trail: tasks a teammate assigned to the
 * viewer, rendered as a "From your team" group of static rows on the scene
 * (same today.module.css trail styling the old trail used). This surface owns
 * no approvals; the Tasks ledger owns those. It shows only real records, fails
 * soft to empty on a read error, and renders nothing when the viewer has no
 * assigned tasks (no fabricated placeholder).
 */
export function TrailTeammateTasks({ nonprofitId, onCountChange }: TrailTeammateTasksProps) {
  const [tasks, setTasks] = useState<TeammateTaskRow[]>([]);

  useEffect(() => {
    if (!nonprofitId) return undefined;
    let alive = true;
    memberTasksApi
      .listAssignedToMe(nonprofitId)
      .then((res) => {
        if (!alive || res.error || !res.data) return;
        setTasks(
          res.data.map((t) => ({
            id: t.id,
            title: t.title,
            subtitle: t.body,
          })),
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [nonprofitId]);

  useEffect(() => {
    onCountChange?.(tasks.length);
  }, [tasks.length, onCountChange]);

  if (tasks.length === 0) return null;

  return (
    <section aria-label="From your team">
      <p className={styles.sectionHead}>From your team</p>
      <div className={styles.trail}>
        {tasks.map((task) => {
          const subtitle = firstSentence(task.subtitle);
          return (
            <div key={task.id} className={`${styles.trailRow} ${styles.trailRowStatic}`}>
              <span className={styles.trailIco} aria-hidden="true">
                <UserPlus size={16} />
              </span>
              <span className={styles.trailBody}>
                <p className={styles.trailTitle}>{task.title}</p>
                {subtitle ? <p className={styles.trailSub}>{subtitle}</p> : null}
              </span>
              <span className={styles.trailChip}>From a teammate</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
