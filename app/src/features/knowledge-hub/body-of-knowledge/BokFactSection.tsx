/**
 * One headed section of the org page: a facet icon chip, a serif heading, and
 * its fact list. Memory-backed facts can be corrected or forgotten in place by
 * an admin (see BokFactRow); typed-source facts stay read-only with their
 * source pill.
 *
 * Presentation only: facts arrive already composed by `buildBokSections`, and no
 * donor identity can reach here because `BokFact` carries none by construction.
 */
import React from 'react';
import { radius, typography } from '@styles/tokens';
import { HUB_TOKENS, getHubDomainTone, hubKickerStyle, hubPanelStyle } from '../knowledgeHubTokens';
import { MEMORY_FACETS } from '../memories/memoryFacets';
import { BokFactRow } from './BokFactRow';
import type { BokFact, BokSection, BokSource } from './bokSections';

export interface CitedFactItem {
  key: string;
  domainKey: string;
  label: string;
  value: string;
  usedIn: string;
  sourceLabel: string;
  isLive: boolean;
}

export function BokCitedFactsGrid({
  facts,
  wide,
}: {
  facts: readonly CitedFactItem[];
  wide: boolean;
}) {
  const liveTone = getHubDomainTone('funding');
  return (
    <section
      aria-label="Facts Phil cites"
      style={{
        display: 'grid',
        gridTemplateColumns: wide && facts.length > 1 ? 'repeat(2, minmax(0, 1fr))' : '1fr',
        gap: '0.65rem',
      }}
    >
      {facts.map((item, idx) => {
        const tone = getHubDomainTone(item.domainKey);
        return (
          <div
            key={`${item.key}-${idx}`}
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '0.45rem',
              padding: '0.75rem 0.9rem',
              borderRadius: radius.lg,
              borderTop: `1px solid ${HUB_TOKENS.borderSubtle}`,
              borderRight: `1px solid ${HUB_TOKENS.borderSubtle}`,
              borderBottom: `1px solid ${HUB_TOKENS.borderSubtle}`,
              borderLeft: `3px solid ${tone.accent}`,
              background: HUB_TOKENS.card,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '0.12rem 0.5rem',
                  borderRadius: radius.pill,
                  background: tone.bg,
                  border: `1px solid ${tone.border}`,
                  color: tone.color,
                  fontSize: typography.xs,
                  fontWeight: typography.bold,
                }}
              >
                {item.label}
              </span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: typography.xs, color: HUB_TOKENS.muted }}>
                  {item.sourceLabel}
                </span>
                {item.isLive ? (
                  <span
                    style={{
                      ...hubKickerStyle,
                      padding: '0.1rem 0.42rem',
                      borderRadius: radius.pill,
                      background: liveTone.bg,
                      color: liveTone.color,
                    }}
                  >
                    Live
                  </span>
                ) : null}
              </div>
            </div>
            <span
              style={{
                fontSize: typography.sm,
                fontWeight: typography.semibold,
                color: HUB_TOKENS.ink,
                lineHeight: 1.4,
              }}
            >
              {item.value}
            </span>
            <span style={{ fontSize: typography.xs, color: HUB_TOKENS.muted }}>
              Used in: {item.usedIn}
            </span>
          </div>
        );
      })}
    </section>
  );
}

const SOURCE_LABEL: Record<BokSource, string> = {
  mission_ledger: 'Organization mission',
  programs: 'Programs',
  grants: 'Grants',
  funding: 'Funding',
  team: 'Team',
  memory: 'Memory',
};

/** Where a fact came from, said in the user's terms rather than the table's. */
export function factBadge(fact: BokFact): string {
  if (fact.source === 'memory' && fact.provenance === 'provided') return 'You told Phil';
  if (fact.source === 'memory' && fact.provenance === 'inferred') return 'Phil inferred';
  return SOURCE_LABEL[fact.source];
}

/** The gold, confident pill is reserved for what the org told Phil directly. */
function isBadgeAccent(fact: BokFact): boolean {
  return fact.source === 'memory' && fact.provenance === 'provided';
}

export interface BokFactSectionProps {
  section: BokSection;
  canManage: boolean;
  onCorrectFact: (
    memoryId: string,
    entityVersion: number | null,
    nextContent: string,
  ) => Promise<void>;
  onForgetFact: (memoryId: string, entityVersion: number | null) => Promise<void>;
}

export function BokFactSection({
  section,
  canManage,
  onCorrectFact,
  onForgetFact,
}: BokFactSectionProps) {
  const facet = MEMORY_FACETS.find((def) => def.id === section.id);
  const Icon = facet?.icon;

  return (
    <section
      aria-label={section.heading}
      style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
        {Icon ? (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '34px',
              height: '34px',
              borderRadius: radius.lg,
              background: HUB_TOKENS.goldSoft,
              color: HUB_TOKENS.gold,
              flexShrink: 0,
            }}
          >
            <Icon size={17} />
          </span>
        ) : null}
        <h3
          style={{
            margin: 0,
            fontFamily: typography.serif,
            fontSize: typography.lg,
            fontWeight: typography.bold,
            color: HUB_TOKENS.ink,
            lineHeight: 1.2,
          }}
        >
          {section.heading}
        </h3>
      </div>

      {section.facts.length === 0 ? (
        <div style={{ fontSize: typography.sm, color: HUB_TOKENS.muted, paddingLeft: 2 }}>
          Nothing recorded yet.
        </div>
      ) : (
        <ul style={{ ...hubPanelStyle, listStyle: 'none', margin: 0, gap: '0.7rem' }}>
          {section.facts.map((fact, index) => (
            <BokFactRow
              key={fact.memoryId ?? `${section.id}-${index}`}
              fact={fact}
              badge={factBadge(fact)}
              badgeAccent={isBadgeAccent(fact)}
              canEdit={canManage}
              onCorrect={onCorrectFact}
              onForget={onForgetFact}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
