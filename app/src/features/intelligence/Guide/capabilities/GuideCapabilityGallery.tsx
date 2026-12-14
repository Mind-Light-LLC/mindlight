import { useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  GUIDE_WORKSPACE_ITEMS,
  guideWorkspaceItem,
  type GuideWorkspaceItem,
} from '@data/guideContent/guideWorkspaceItems';
import type { GuideStyles } from '../constants';
import CapabilityCard from './CapabilityCard';
import CapabilityModal from './CapabilityModal';
import styles from './gallery.module.css';
import type { GuideCapability } from './types';

/**
 * The Guide's use-case gallery, organized by workspace item.
 *
 * The old gallery grouped by invented buckets ("Create and manage", "Mission and
 * strategy"), which are names that exist nowhere in the product. A reader had to
 * translate a bucket into a tab before they could act on anything. The spine is
 * now `GUIDE_WORKSPACE_ITEMS`, which mirrors the real rail, so the heading over
 * a card is a place the reader can go.
 *
 * A workspace item with no use cases renders NOTHING rather than an empty
 * section. That is what keeps the mirror honest as capabilities move: Giving Map
 * is a live tab with no Phil use case today, and an empty "Giving Map" heading
 * would read as a feature we forgot to describe.
 */

const ALL = 'all';

interface GalleryGroup {
  item: GuideWorkspaceItem;
  capabilities: GuideCapability[];
}

function groupByWorkspaceItem(capabilities: GuideCapability[]): GalleryGroup[] {
  return GUIDE_WORKSPACE_ITEMS.map((item) => ({
    item,
    capabilities: capabilities.filter((cap) => guideWorkspaceItem(cap.workspace).id === item.id),
  })).filter((group) => group.capabilities.length > 0);
}

interface GuideCapabilityGalleryProps {
  capabilities: GuideCapability[];
  styles: GuideStyles;
}

export default function GuideCapabilityGallery({
  capabilities,
  styles: guideStyles,
}: GuideCapabilityGalleryProps) {
  const [filter, setFilter] = useState<string>(ALL);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const groups = useMemo(() => groupByWorkspaceItem(capabilities), [capabilities]);
  const visible = useMemo(
    () => (filter === ALL ? groups : groups.filter((group) => group.item.id === filter)),
    [groups, filter],
  );
  /** Flattened in render order, so prev/next in the dialog match what is on screen. */
  const walk = useMemo(() => visible.flatMap((group) => group.capabilities), [visible]);

  const open = openIndex === null ? null : walk[openIndex];
  const openItem = open ? guideWorkspaceItem(open.workspace) : null;

  const cssVars = {
    '--gc-text': guideStyles.text,
    '--gc-subtext': guideStyles.subtext,
    '--gc-border': guideStyles.border,
    '--gc-card-bg': guideStyles.cardBg,
    '--gc-media-ground': guideStyles.cardBg,
    '--gc-dialog-bg': guideStyles.sidebarBg,
    '--gc-accent': guideStyles.accent,
  } as React.CSSProperties;

  const select = (next: string) => {
    setFilter(next);
    setOpenIndex(null);
  };

  return (
    <div className={styles.gallery} style={cssVars}>
      <h2 className={styles.heading}>USE CASES, TAB BY TAB</h2>
      <p className={styles.lead}>
        What Phil does, grouped by the part of the workspace you would be in when you ask. Open any
        card for the screen it happens on and the steps. Items marked Rolling out are on the way as
        Mind Light opens to the public, and a frame that says clip in production means we have not
        filmed it yet, not that it is missing.
      </p>

      <div className={styles.filters} role="group" aria-label="Filter use cases by workspace item">
        <button
          type="button"
          onClick={() => select(ALL)}
          aria-pressed={filter === ALL}
          className={filter === ALL ? `${styles.chip} ${styles.chipActive}` : styles.chip}
          style={{ '--gc-chip-accent': guideStyles.accent } as React.CSSProperties}
        >
          Everything
          <span className={styles.chipCount}>{capabilities.length}</span>
        </button>

        {groups.map(({ item, capabilities: inGroup }) => (
          <button
            key={item.id}
            type="button"
            onClick={() => select(item.id)}
            aria-pressed={filter === item.id}
            className={filter === item.id ? `${styles.chip} ${styles.chipActive}` : styles.chip}
            style={{ '--gc-chip-accent': item.accent } as React.CSSProperties}
          >
            <span className={styles.chipDot} aria-hidden="true" />
            {item.label}
            <span className={styles.chipCount}>{inGroup.length}</span>
          </button>
        ))}
      </div>

      {visible.map(({ item, capabilities: inGroup }) => (
        <section
          key={item.id}
          className={styles.section}
          style={{ '--gc-accent': item.accent } as React.CSSProperties}
          aria-label={item.label}
        >
          <div className={styles.sectionHead}>
            <span className={styles.sectionLabel}>{item.label}</span>
            <span className={styles.sectionCount}>
              {inGroup.length} {inGroup.length === 1 ? 'use case' : 'use cases'}
            </span>
            <span className={styles.sectionBlurb}>{item.blurb}</span>
          </div>

          <div className={styles.grid}>
            {inGroup.map((capability) => (
              <CapabilityCard
                key={capability.id}
                capability={capability}
                tabLabel={item.label}
                onOpen={() => setOpenIndex(walk.findIndex((entry) => entry.id === capability.id))}
              />
            ))}
          </div>
        </section>
      ))}

      {/*
        One stable modal key on purpose. Keying by capability id would unmount and
        remount the dialog on every prev/next, replaying the enter animation,
        resetting scroll, and briefly putting two dialogs in the DOM at once.
      */}
      <AnimatePresence>
        {open && openItem && openIndex !== null && (
          <CapabilityModal
            key="capability-walkthrough"
            capability={open}
            tabLabel={openItem.label}
            accent={openItem.accent}
            position={openIndex + 1}
            total={walk.length}
            onClose={() => setOpenIndex(null)}
            onPrev={() => setOpenIndex((index) => Math.max(0, (index ?? 0) - 1))}
            onNext={() => setOpenIndex((index) => Math.min(walk.length - 1, (index ?? 0) + 1))}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
