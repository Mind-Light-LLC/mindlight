import React, { useEffect, useMemo, useState } from 'react';

/** Typed subtitle under “Mind Light” on the changelog hero. */
export const CHANGELOG_TITLE_WORD = 'CHANGELOG';

export const CHANGELOG_TITLE_MS_PER_CHAR = 72;

const ChangelogTitleTypewriter: React.FC = () => {
  const [count, setCount] = useState(0);
  const [done, setDone] = useState(false);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    if (typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const full = CHANGELOG_TITLE_WORD;
  const visible = reducedMotion ? full : full.slice(0, count);

  useEffect(() => {
    if (reducedMotion) {
      setCount(full.length);
      setDone(true);
      return undefined;
    }

    if (count >= full.length) {
      setDone(true);
      return undefined;
    }

    const id = window.setTimeout(() => {
      setCount((c) => c + 1);
    }, CHANGELOG_TITLE_MS_PER_CHAR);

    return () => window.clearTimeout(id);
  }, [count, full.length, reducedMotion]);

  return (
    <span
      className="ml-changelog-title-tag ml-changelog-typewriter ml-changelog-typewriter--title"
      aria-live="polite"
    >
      <span className="ml-changelog-typewriter-line">
        <span className="ml-changelog-typewriter-text">{visible}</span>
        <span className={`ml-changelog-typewriter-cursor${done ? ' is-done' : ''}`} aria-hidden />
      </span>
    </span>
  );
};

export default ChangelogTitleTypewriter;
