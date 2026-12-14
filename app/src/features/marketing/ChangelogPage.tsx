import React from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import PageMeta from '@components/ui/PageMeta';
import { CHANGELOG_RELEASES, ReleaseEntry } from './changelog';
import ChangelogTitleTypewriter from './changelog/ChangelogTitleTypewriter';
import './changelog/changelogPage.css';
import './changelog/changelogTypewriter.css';
import './changelog/changelogReleaseCard.css';

const ChangelogPage: React.FC = () => {
  return (
    <>
      <PageMeta
        title="Changelog"
        description="See which version of Mind Light you are on and what shipped in each release."
        path="/changelog"
      />

      <div className="ml-changelog-page" data-page="changelog">
        <div className="ml-changelog-shell">
          <header className="ml-changelog-header">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <h1 className="ml-changelog-title">
                <img
                  className="ml-changelog-title-logo"
                  src="/images/mind-light-logo.svg"
                  alt="Mind Light"
                />
                <ChangelogTitleTypewriter />
              </h1>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="ml-changelog-actions"
            >
              <a
                href="mailto:hello@mindlight.studio?subject=Mind%20Light%20Changelog"
                className="ml-changelog-pill-link"
              >
                Send an email to hello@mindlight.studio
                <ArrowUpRight style={{ width: 14, height: 14, opacity: 0.7 }} aria-hidden />
              </a>
            </motion.div>
          </header>

          <div className="ml-changelog-table-head">
            <span>Version</span>
            <span>Description</span>
          </div>

          <section className="ml-changelog-list" aria-label="Release history">
            {CHANGELOG_RELEASES.map((release, idx) => (
              <ReleaseEntry
                key={`${release.version}-${release.dateValue}`}
                release={release}
                isLatest={idx === 0}
              />
            ))}
          </section>
        </div>
      </div>
    </>
  );
};

export default ChangelogPage;
