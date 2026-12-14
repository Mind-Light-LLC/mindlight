/**
 * Renders the parsed narrative document as prose and real lists.
 *
 * This is what replaced the `white-space: pre-wrap` dump of the raw Markdown string.
 * The document is authored as Markdown server-side, so that paragraph showed literal
 * '#' and '-' characters to the user. `parseNarrativeDocument` turns it into blocks;
 * this turns blocks into semantic HTML (<h4> + <p> + <ul>), which is both the fix and
 * an accessibility improvement (a list now announces as a list).
 *
 * Presentation only: no parsing here, no state, no I/O.
 */
import React from 'react';
import { typography } from '@styles/tokens';
import { HUB_TOKENS } from '../knowledgeHubTokens';
import type { NarrativeSection } from './narrativeDoc';

export interface NarrativeBodyProps {
  sections: NarrativeSection[];
}

export function NarrativeBody({ sections }: NarrativeBodyProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      {sections.map((section) => (
        <section
          key={section.id}
          style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}
        >
          {section.title ? (
            <h4
              style={{
                margin: 0,
                fontFamily: typography.serif,
                fontSize: typography.base,
                fontWeight: typography.bold,
                color: HUB_TOKENS.ink,
              }}
            >
              {section.title}
            </h4>
          ) : null}

          {section.blocks.map((block, index) =>
            block.kind === 'list' ? (
              <ul
                key={`${section.id}-${index}`}
                style={{
                  margin: 0,
                  paddingLeft: '1.1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.3rem',
                }}
              >
                {block.items.map((item, itemIndex) => (
                  <li
                    key={`${section.id}-${index}-${itemIndex}`}
                    style={{
                      fontSize: typography.base,
                      color: HUB_TOKENS.ink,
                      lineHeight: typography.loose,
                    }}
                  >
                    {item}
                  </li>
                ))}
              </ul>
            ) : (
              <p
                key={`${section.id}-${index}`}
                style={{
                  margin: 0,
                  fontSize: typography.base,
                  color: HUB_TOKENS.ink,
                  lineHeight: typography.loose,
                }}
              >
                {block.text}
              </p>
            ),
          )}
        </section>
      ))}
    </div>
  );
}
