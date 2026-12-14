import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import type { ChangelogRelease, ChangelogCategory } from './changelogData';
import { ALL_CATEGORIES } from './changelogData';

const ROW_LABEL: Record<ChangelogCategory, string> = {
  'Product Releases': 'Product',
  'Site Improvements': 'Improvements',
  'Bug Fixes': 'Fixes',
};

const DOT_MOD: Record<ChangelogCategory, 'product' | 'improvements' | 'fixes'> = {
  'Product Releases': 'product',
  'Site Improvements': 'improvements',
  'Bug Fixes': 'fixes',
};

interface ReleaseEntryProps {
  release: ChangelogRelease;
  isLatest: boolean;
}

const ReleaseEntry: React.FC<ReleaseEntryProps> = ({ release, isLatest }) => {
  const [expandedCategory, setExpandedCategory] = useState<ChangelogCategory | null>(null);

  const countFor = (cat: ChangelogCategory): number => {
    const block = release.categories.find((c) => c.category === cat);
    return block ? block.items.length : 0;
  };

  const toggle = (cat: ChangelogCategory) => {
    setExpandedCategory((prev) => (prev === cat ? null : cat));
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="ml-changelog-release"
    >
      <div>
        <div className="ml-changelog-version-row">
          <p className="ml-changelog-version">{release.version}</p>
          {isLatest && <span className="ml-changelog-latest">Latest</span>}
        </div>
        <p className="ml-changelog-date">{release.dateLabel}</p>
      </div>

      <div className="ml-changelog-card">
        <div className="ml-changelog-card-body">
          <div className="ml-changelog-card-copy">
            <div className="ml-changelog-card-headline">
              <h3>{release.title}</h3>
              <p>{release.summary}</p>
            </div>
          </div>

          <div className="ml-changelog-cats">
            {ALL_CATEGORIES.map((cat) => {
              const count = countFor(cat);
              const label = ROW_LABEL[cat];
              const isOpen = expandedCategory === cat;
              const hasItems = count > 0;

              return (
                <div key={cat} className="ml-changelog-cat-row">
                  <button
                    type="button"
                    onClick={() => hasItems && toggle(cat)}
                    disabled={!hasItems}
                    aria-expanded={isOpen}
                    className={`ml-changelog-cat-btn${isOpen && hasItems ? ' is-open' : ''}`}
                  >
                    <span>
                      {label} ({count})
                    </span>
                    <ChevronDown aria-hidden />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {expandedCategory && countFor(expandedCategory) > 0 && (
            <motion.div
              key={expandedCategory}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="ml-changelog-details"
            >
              <ul>
                {release.categories
                  .find((c) => c.category === expandedCategory)
                  ?.items.map((item) => (
                    <li key={`${expandedCategory}-${item.title}`}>
                      <span
                        className={`ml-changelog-dot ml-changelog-dot--${DOT_MOD[expandedCategory]}`}
                      />
                      <div>
                        <span className="ml-changelog-item-title">{item.title}</span>
                        <p className="ml-changelog-item-desc">{item.description}</p>
                      </div>
                    </li>
                  ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.article>
  );
};

export default ReleaseEntry;
