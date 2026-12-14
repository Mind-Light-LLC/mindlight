/**
 * One Body of Knowledge facet: heading plus a roster of clickable entity cards.
 * Empty facets stay visible with an honest empty line so the page does not
 * pretend a missing program list is a design choice.
 */
import React from 'react';
import { radius, typography } from '@styles/tokens';
import { HUB_TOKENS, getHubDomainTone } from '../knowledgeHubTokens';
import { MEMORY_FACETS } from '../memories/memoryFacets';
import { BokEntityCard } from './BokEntityCard';
import type { BokEntitySection as BokEntitySectionModel } from './bokEntityTypes';

export interface BokEntitySectionProps {
  section: BokEntitySectionModel;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function BokEntitySection({ section, selectedId, onSelect }: BokEntitySectionProps) {
  const facet = MEMORY_FACETS.find((def) => def.id === section.id);
  const Icon = facet?.icon;
  const count = section.entities.length;
  const tone = getHubDomainTone(section.id);

  return (
    <section
      aria-label={section.heading}
      style={{
        display: 'flex',
        flexDirection: count === 0 ? 'row' : 'column',
        alignItems: count === 0 ? 'center' : 'stretch',
        justifyContent: count === 0 ? 'space-between' : 'flex-start',
        gap: '0.65rem',
        ...(count === 0
          ? {
              padding: '0.55rem 0.85rem',
              borderRadius: radius.lg,
              background: HUB_TOKENS.bgSurface,
              border: `1px solid ${HUB_TOKENS.borderSubtle}`,
            }
          : {}),
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
        {Icon ? (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: count === 0 ? '28px' : '34px',
              height: count === 0 ? '28px' : '34px',
              borderRadius: radius.lg,
              background: tone.bg,
              border: `1px solid ${tone.border}`,
              color: tone.color,
              flexShrink: 0,
            }}
          >
            <Icon size={count === 0 ? 15 : 17} />
          </span>
        ) : null}
        <div style={{ minWidth: 0 }}>
          <h3
            style={{
              margin: 0,
              fontFamily: typography.serif,
              fontSize: count === 0 ? typography.base : typography.lg,
              fontWeight: typography.bold,
              color: HUB_TOKENS.ink,
              lineHeight: 1.2,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            {section.heading}
            {count > 0 ? (
              <span
                style={{
                  padding: '0.1rem 0.45rem',
                  borderRadius: radius.pill,
                  background: tone.bg,
                  color: tone.color,
                  fontFamily: typography.family,
                  fontSize: typography.xs,
                  fontWeight: typography.bold,
                }}
              >
                {count}
              </span>
            ) : null}
          </h3>
        </div>
      </div>

      {count === 0 ? (
        <div style={{ fontSize: typography.xs, color: HUB_TOKENS.muted }}>
          Nothing recorded yet.
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(15.5rem, 1fr))',
            gap: '0.65rem',
          }}
        >
          {section.entities.map((entity) => (
            <BokEntityCard
              key={entity.id}
              entity={entity}
              selected={selectedId === entity.id}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </section>
  );
}
