import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ROLES } from './learnMoreContent';
import type { RoleId } from './learnMoreContent';
import styles from './learnMore.module.css';

/**
 * One workspace, three tabs, opening on your role. The switcher is a real
 * tablist (arrow keys move between roles); the panel swaps the three numbers
 * that role sees first. Every number is an example.
 */
export function WorkspaceRoles(): JSX.Element {
  const reduced = useReducedMotion() ?? false;
  const [active, setActive] = useState<RoleId>('ed');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const role = ROLES.find((r) => r.id === active) ?? ROLES[0];

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % ROLES.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp')
      next = (index - 1 + ROLES.length) % ROLES.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = ROLES.length - 1;
    if (next < 0) return;
    event.preventDefault();
    setActive(ROLES[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <div>
      <div className={styles.chips} role="tablist" aria-label="Choose a role">
        {ROLES.map((r, i) => {
          const selected = r.id === active;
          return (
            <button
              key={r.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`learn-more-role-${r.id}`}
              aria-selected={selected}
              aria-controls="learn-more-role-panel"
              tabIndex={selected ? 0 : -1}
              className={`${styles.chip} ${selected ? styles.chipActive : ''}`}
              onClick={() => setActive(r.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
            >
              {r.name}
            </button>
          );
        })}
      </div>
      <div
        id="learn-more-role-panel"
        role="tabpanel"
        aria-labelledby={`learn-more-role-${role.id}`}
        data-testid="learn-more-role-panel"
      >
        <p className={styles.muted} style={{ margin: '0 0 0.9rem' }}>
          {role.opensOn}. <span className={styles.tag}>Example numbers</span>
        </p>
        <AnimatePresence mode="wait">
          <motion.div
            key={role.id}
            className={styles.metrics}
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.28 }}
          >
            {role.metrics.map((m) => (
              <div key={m.label} className={styles.metric}>
                <span className={styles.tag}>{m.tab}</span>
                <span className={styles.metricValue}>{m.value}</span>
                <span className={styles.muted}>{m.label}</span>
              </div>
            ))}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
