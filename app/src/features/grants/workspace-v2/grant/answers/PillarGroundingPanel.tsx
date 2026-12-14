import React, { useState } from 'react';
import {
  GRANTS_ACCENT,
  GRANT_TYPE,
  GRANT_WORKSPACE_TOKENS as T,
  SECTION_STATUS_COLORS,
  SUCCESS_BORDER,
  SUCCESS_SOFT,
  URGENT,
  grantsGlass,
} from '../../grantWorkspaceTokens';
import type { GroundingPillar, GroundingFact } from './groundingModel';

/**
 * Your records: the three pillars (Mission and Strategy, People and Capacity,
 * Financials and Track Record), shown from existing `@api` reads. Empty pillars
 * collapse into a compact quiet line so populated records stay front-and-center,
 * and quick filter pills let the writer narrow records while drafting.
 */

export interface PillarGroundingPanelProps {
  pillars: GroundingPillar[];
  loading?: boolean;
  error?: string | null;
  /** Called with a fact's text when the writer inserts it. Optional (read-only view). */
  onInsertFact?: (fact: GroundingFact) => void;
}

const PILLAR_COLOR: Record<string, string> = {
  mission: GRANTS_ACCENT,
  people: SECTION_STATUS_COLORS.in_review,
  financials: SECTION_STATUS_COLORS.done,
};

const FILTER_LABELS: Record<string, string> = {
  all: 'All',
  mission: 'Mission',
  people: 'Team',
  financials: 'Programs',
};

const stateBoxStyle: React.CSSProperties = {
  ...grantsGlass('surface'),
  ...GRANT_TYPE.body,
  borderRadius: '0.85rem',
  padding: '1.1rem',
  color: T.muted,
  textAlign: 'center',
};

const emptyPillarCopy: Record<string, string> = {
  mission: 'No mission or strategy details yet. Add them in your Mission workspace.',
  people: 'No teammates on the roster yet. Invite your team to ground capacity.',
  financials: 'No programs yet. Add your programs to evidence your track record.',
};

function FactRow({
  fact,
  accent,
  onInsertFact,
}: {
  fact: GroundingFact;
  accent: string;
  onInsertFact?: (fact: GroundingFact) => void;
}): React.ReactElement {
  return (
    <li
      style={{
        display: 'flex',
        gap: '0.5rem',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        padding: '0.55rem 0.65rem',
        borderRadius: '0.65rem',
        background: T.card,
        border: `1px solid ${T.borderSubtle}`,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.12rem', minWidth: 0 }}>
        <span style={{ ...GRANT_TYPE.eyebrow, color: accent }}>{fact.label}</span>
        <span style={{ ...GRANT_TYPE.meta, color: T.ink, lineHeight: 1.4 }}>{fact.text}</span>
      </div>
      {onInsertFact && (
        <button
          type="button"
          aria-label={`Insert ${fact.label} fact`}
          onClick={() => onInsertFact(fact)}
          style={{
            ...GRANT_TYPE.meta,
            background: SUCCESS_SOFT,
            color: SECTION_STATUS_COLORS.done,
            border: `1px solid ${SUCCESS_BORDER}`,
            borderRadius: '999px',
            height: '1.5rem',
            padding: '0 0.6rem',
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            flexShrink: 0,
            fontFamily: T.font,
            display: 'inline-flex',
            alignItems: 'center',
          }}
        >
          + Insert
        </button>
      )}
    </li>
  );
}

function PillarCard({
  pillar,
  onInsertFact,
}: {
  pillar: GroundingPillar;
  onInsertFact?: (fact: GroundingFact) => void;
}): React.ReactElement {
  const accent = PILLAR_COLOR[pillar.key] ?? GRANTS_ACCENT;
  const isEmpty = pillar.facts.length === 0;

  return (
    <section
      aria-label={pillar.title}
      style={{
        background: isEmpty ? T.bgSurface : T.card,
        border: `1px solid ${T.borderSubtle}`,
        borderRadius: '0.75rem',
        padding: isEmpty ? '0.6rem 0.75rem' : '0.75rem',
        display: 'flex',
        flexDirection: 'column',
        gap: isEmpty ? '0.25rem' : '0.5rem',
      }}
    >
      <div
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span
            aria-hidden="true"
            style={{
              width: '0.48rem',
              height: '0.48rem',
              borderRadius: '999px',
              background: accent,
              flexShrink: 0,
            }}
          />
          <h4 style={{ ...GRANT_TYPE.meta, fontWeight: 700, color: T.ink, margin: 0 }}>
            {pillar.title}
          </h4>
        </div>
        {!isEmpty && (
          <span style={{ ...GRANT_TYPE.meta, color: T.muted, fontSize: '0.72rem' }}>
            {pillar.facts.length}
          </span>
        )}
      </div>

      {isEmpty ? (
        <p
          role="status"
          style={{ ...GRANT_TYPE.meta, color: T.muted, margin: 0, fontSize: '0.74rem' }}
        >
          {emptyPillarCopy[pillar.key] ?? 'No details yet.'}
        </p>
      ) : (
        <ul
          aria-label={`${pillar.title} facts`}
          style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.4rem' }}
        >
          {pillar.facts.map((fact) => (
            <FactRow key={fact.id} fact={fact} accent={accent} onInsertFact={onInsertFact} />
          ))}
        </ul>
      )}
    </section>
  );
}

const PillarGroundingPanel: React.FC<PillarGroundingPanelProps> = ({
  pillars,
  loading = false,
  error = null,
  onInsertFact,
}) => {
  const [filterKey, setFilterKey] = useState<string>('all');

  if (loading) {
    return (
      <aside aria-label="Your records" style={stateBoxStyle}>
        Loading your records...
      </aside>
    );
  }
  if (error) {
    return (
      <aside aria-label="Your records" role="alert" style={{ ...stateBoxStyle, color: URGENT }}>
        Could not load your records: {error}
      </aside>
    );
  }

  const PILLAR_RANK: Record<string, number> = { financials: 0, mission: 1, people: 2 };
  const ordered = [...pillars].sort((a, b) => {
    const popDiff = Number(b.facts.length > 0) - Number(a.facts.length > 0);
    if (popDiff !== 0) return popDiff;
    return (PILLAR_RANK[a.key] ?? 9) - (PILLAR_RANK[b.key] ?? 9);
  });
  const visible = filterKey === 'all' ? ordered : ordered.filter((p) => p.key === filterKey);
  const filterOptions = ['all', 'financials', 'mission', 'people'].filter(
    (k) => k === 'all' || pillars.some((p) => p.key === k),
  );

  return (
    <aside
      aria-label="Your records"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
        fontFamily: T.font,
      }}
    >
      <div>
        <h3 style={{ ...GRANT_TYPE.heading, color: T.ink, margin: 0 }}>Your records</h3>
        <p style={{ ...GRANT_TYPE.meta, color: T.muted, margin: '0.15rem 0 0' }}>
          Click Insert to drop a verified fact into the active answer.
        </p>
      </div>

      {pillars.length > 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
          {filterOptions.map((key) => {
            const active = filterKey === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilterKey(key)}
                style={{
                  ...GRANT_TYPE.meta,
                  height: '1.55rem',
                  padding: '0 0.6rem',
                  borderRadius: '999px',
                  border: `1px solid ${active ? T.ink : T.borderSubtle}`,
                  background: active ? T.ink : T.card,
                  color: active ? '#ffffff' : T.muted,
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontFamily: T.font,
                }}
              >
                {FILTER_LABELS[key] ?? key}
              </button>
            );
          })}
        </div>
      )}

      {visible.map((pillar) => (
        <PillarCard key={pillar.key} pillar={pillar} onInsertFact={onInsertFact} />
      ))}
    </aside>
  );
};

export default PillarGroundingPanel;
