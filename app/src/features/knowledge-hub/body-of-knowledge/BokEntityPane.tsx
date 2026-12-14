/**
 * Memory-first page for one Body of Knowledge entity. What we remember leads;
 * the live record (position, budget, mission text) follows as "On the record".
 *
 * Attached memories and note entities can be corrected or forgotten in place
 * by an admin. Typed-source fields stay read-only.
 */
import React from 'react';
import { ArrowLeft } from 'lucide-react';

import { typography } from '@styles/tokens';
import { HUB_TOKENS, hubKickerStyle, hubPanelStyle, hubPillStyle } from '../knowledgeHubTokens';
import { MemoryActionButton } from '../memories/MemoryActionButton';
import type { MemoryEntry } from '../types';
import type { BokEntity } from './bokEntityTypes';
import { BokMemoryRow } from './BokMemoryRow';
import { factBadge } from './BokFactSection';

export interface BokEntityPaneProps {
  entity: BokEntity;
  memories: MemoryEntry[];
  canManage: boolean;
  /** Narrow layout: a Back control that clears the selection. */
  onBack?: () => void;
  onCorrectFact: (
    memoryId: string,
    entityVersion: number | null,
    nextContent: string,
  ) => Promise<void>;
  onForgetFact: (memoryId: string, entityVersion: number | null) => Promise<void>;
}

function recordBadge(entity: BokEntity): string {
  if (entity.source === 'memory') {
    return factBadge({
      value: entity.title,
      source: 'memory',
      provenance: entity.provenance,
    });
  }
  return factBadge({ value: entity.title, source: entity.source });
}

function initials(title: string): string {
  const parts = title.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`.toUpperCase();
}

export function BokEntityPane({
  entity,
  memories,
  canManage,
  onBack,
  onCorrectFact,
  onForgetFact,
}: BokEntityPaneProps) {
  const recordFields = entity.kind === 'note' ? [] : entity.fields;

  return (
    <article
      aria-label={`${entity.title} in organizational memory`}
      style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}
    >
      {onBack ? (
        <MemoryActionButton label="Back" tone="neutral" icon={ArrowLeft} onClick={onBack} />
      ) : null}

      <header style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem' }}>
        {entity.imageUrl ? (
          <img
            src={entity.imageUrl}
            alt=""
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              objectFit: 'cover',
              flexShrink: 0,
            }}
          />
        ) : (
          <span
            aria-hidden
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: HUB_TOKENS.goldSoft,
              color: HUB_TOKENS.gold,
              fontSize: typography.base,
              fontWeight: typography.bold,
            }}
          >
            {initials(entity.title)}
          </span>
        )}
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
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
            {entity.title}
          </h3>
          {entity.subtitle ? (
            <p style={{ margin: 0, fontSize: typography.sm, color: HUB_TOKENS.muted }}>
              {entity.subtitle}
            </p>
          ) : null}
          <span style={hubPillStyle(entity.provenance === 'provided')}>{recordBadge(entity)}</span>
        </div>
      </header>

      <section aria-label="What we remember" style={hubPanelStyle}>
        <p style={hubKickerStyle}>What we remember</p>
        {memories.length === 0 ? (
          <p
            style={{ margin: 0, fontSize: typography.sm, color: HUB_TOKENS.muted, lineHeight: 1.5 }}
          >
            Nothing remembered about {entity.title} yet. Notes Phil saves, or that you confirm, will
            show here.
          </p>
        ) : (
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.7rem',
            }}
          >
            {memories.map((entry) => (
              <BokMemoryRow
                key={entry.id}
                entry={entry}
                canManage={canManage}
                onCorrect={onCorrectFact}
                onForget={onForgetFact}
              />
            ))}
          </ul>
        )}
      </section>

      {recordFields.length > 0 ? (
        <section aria-label="On the record" style={hubPanelStyle}>
          <p style={hubKickerStyle}>On the record</p>
          <dl style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {recordFields.map((field) => (
              <div
                key={field.label}
                style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}
              >
                <dt
                  style={{
                    fontSize: typography.xs,
                    fontWeight: typography.bold,
                    color: HUB_TOKENS.muted,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  }}
                >
                  {field.label}
                </dt>
                <dd
                  style={{
                    margin: 0,
                    fontSize: typography.sm,
                    color: HUB_TOKENS.ink,
                    lineHeight: 1.5,
                  }}
                >
                  {field.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </article>
  );
}
