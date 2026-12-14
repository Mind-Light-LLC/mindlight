/**
 * "The keeper's log" — testimonials as dated log entries, NOT cards.
 *
 * DELIBERATELY UNMOUNTED until real quotes exist (honesty rule: no invented
 * testimonials on the landing page). When founding-pilot quotes are in hand,
 * mount it in BelowTheFold with real entries:
 *
 *   <KeepersLog entries={[{ date: 'Mar 4', text: '…', attribution: 'ED, …' }]} />
 *
 * Renders nothing when the log is empty, so mounting early is also safe.
 */
import React from 'react';

import { SectionHeader, SectionShell, VIG } from './vignetteShared';

export interface KeeperEntry {
  date: string;
  text: string;
  attribution: string;
}

interface KeepersLogProps {
  entries: KeeperEntry[];
}

export function KeepersLog({ entries }: KeepersLogProps): JSX.Element | null {
  if (entries.length === 0) return null;

  return (
    <SectionShell id="keepers-log">
      <SectionHeader
        eyebrow="The keeper’s log"
        title="Entries from the people running it"
        sub="Dated notes from working workspaces, kept short and real."
      />
      <div style={{ maxWidth: 720, display: 'flex', flexDirection: 'column' }}>
        {entries.map((entry, i) => (
          <figure
            key={`${entry.date}-${i}`}
            style={{
              margin: 0,
              display: 'flex',
              gap: 'clamp(0.9rem, 2vw, 1.4rem)',
              padding: '1.15rem 0.25rem',
              borderBottom: i < entries.length - 1 ? `1px solid ${VIG.borderStrong}` : 'none',
            }}
          >
            <figcaption
              style={{
                flex: 'none',
                width: 'clamp(3.5rem, 8vw, 4.5rem)',
                fontSize: 11.5,
                fontWeight: 800,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: VIG.goldDeep,
                paddingTop: 5,
              }}
            >
              {entry.date}
            </figcaption>
            <div>
              <p
                style={{
                  margin: 0,
                  fontFamily: VIG.serif,
                  fontSize: 'clamp(1.05rem, 1.9vw, 1.3rem)',
                  lineHeight: 1.6,
                  color: VIG.ink,
                  fontWeight: 500,
                }}
              >
                {entry.text}
              </p>
              <p
                style={{ margin: '0.4rem 0 0', fontSize: 12.5, fontWeight: 700, color: VIG.muted }}
              >
                {entry.attribution}
              </p>
            </div>
          </figure>
        ))}
      </div>
    </SectionShell>
  );
}
