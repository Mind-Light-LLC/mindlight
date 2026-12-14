import React from 'react';
import { GRANT_WORKSPACE_TOKENS as T, SECTION_STATUS_COLORS } from '../../grantWorkspaceTokens';
import { CitationChip } from '../../../components/CitationChip';
import type { ExtractedRequirement } from '@api';

/**
 * One labelled group of extracted requirement rows (for example Timeline and
 * funding), sharing the Eligibility stage body row shape (Board 37). Renders only
 * when the group has rows; the parent panel omits it entirely otherwise, so an
 * absent kind shows no empty header. Each cited row carries the existing
 * `CitationChip`; an un-cited row renders no chip. Rows stay readable at 360px.
 */

export interface RequirementGroupProps {
  /** The group heading (for example "Eligibility"). */
  title: string;
  rows: ExtractedRequirement[];
}

export const RequirementGroup: React.FC<RequirementGroupProps> = ({ title, rows }) => {
  if (rows.length === 0) return null;
  return (
    <section
      data-testid="requirement-group"
      aria-label={title}
      style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
    >
      <h3
        style={{
          margin: 0,
          fontFamily: T.serif,
          fontSize: '0.95rem',
          fontWeight: 600,
          color: T.ink,
        }}
      >
        {title}
      </h3>
      <ul
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        {rows.map((row) => (
          <li
            key={row.id}
            data-testid="requirement-row"
            style={{
              background: T.bgSurface,
              borderRadius: 12,
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div style={{ flex: '1 1 auto', minWidth: 0 }}>
              <div
                style={{
                  color: T.ink,
                  fontSize: 14,
                  fontWeight: 600,
                  overflowWrap: 'anywhere',
                }}
              >
                {row.label}
              </div>
              {row.value ? (
                <div
                  style={{
                    color: T.muted,
                    fontSize: 12,
                    marginTop: 2,
                    overflowWrap: 'anywhere',
                  }}
                >
                  {row.value}
                </div>
              ) : null}
              {row.citation ? (
                <div style={{ marginTop: 4 }}>
                  <CitationChip
                    label={row.citation.page || 'NOFO'}
                    snippet={row.citation.snippet}
                  />
                </div>
              ) : null}
            </div>
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: SECTION_STATUS_COLORS.done,
                flexShrink: 0,
              }}
            >
              Read
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
};
