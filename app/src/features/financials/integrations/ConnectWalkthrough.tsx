import React from 'react';
import { ExternalLink, Info } from 'lucide-react';

import { FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';
import { LIGHT_CARD } from './connectFieldTheme';
import type { ConnectWalkthrough as Walkthrough } from './connectWalkthroughs';

/**
 * The numbered route to a provider's credential, rendered above the field that
 * asks for it.
 *
 * What this replaced: one sentence of the form "In <Provider>, open Settings and
 * find API keys", next to a link labelled "How to issue a key". For three of the
 * five providers that sentence described a screen that does not exist, and the
 * Neon link was a 404. See `connectWalkthroughs.ts` for which, and for the source
 * each step is read from.
 *
 * The `request` heading is not decoration. When a key can only come from the
 * provider's support team, someone who has been told to "open Settings" reads the
 * missing page as their own mistake and keeps looking. Naming the wait is the
 * whole fix.
 */

export interface ConnectWalkthroughProps {
  walkthrough: Walkthrough;
  /** Provider display name, as the catalog spells it. */
  providerName: string;
}

const HEADING: Record<Walkthrough['issuance'], (name: string) => string> = {
  'self-serve': (name) => `Where to find this in ${name}`,
  request: (name) => `How to request this from ${name}`,
};

export function ConnectWalkthrough({
  walkthrough,
  providerName,
}: ConnectWalkthroughProps): JSX.Element {
  const heading = HEADING[walkthrough.issuance](providerName);

  return (
    <section
      aria-label={heading}
      style={{
        background: LIGHT_CARD.panelFill,
        border: `1px solid ${LIGHT_CARD.panelBorder}`,
        borderRadius: '14px',
        padding: '1rem',
      }}
    >
      <h3
        style={{
          margin: '0 0 0.75rem',
          fontSize: '0.72rem',
          fontWeight: 800,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          color: LIGHT_CARD.stepInk,
        }}
      >
        {heading}
      </h3>

      <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: '0.7rem' }}>
        {walkthrough.steps.map((step, index) => (
          <li key={step.text} style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start' }}>
            <span
              aria-hidden="true"
              style={{
                flexShrink: 0,
                width: '1.15rem',
                height: '1.15rem',
                borderRadius: '50%',
                background: LIGHT_CARD.pathFill,
                color: LIGHT_CARD.stepInk,
                fontSize: '0.66rem',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: '0.08rem',
              }}
            >
              {index + 1}
            </span>
            <div style={{ minWidth: 0 }}>
              <span style={{ fontSize: '0.79rem', color: LIGHT_CARD.stepInk, lineHeight: 1.5 }}>
                {step.text}
              </span>
              {step.path && (
                <div
                  style={{
                    marginTop: '0.3rem',
                    display: 'inline-block',
                    maxWidth: '100%',
                    padding: '0.2rem 0.45rem',
                    background: LIGHT_CARD.pathFill,
                    color: LIGHT_CARD.pathInk,
                    borderRadius: '6px',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    fontFamily:
                      'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
                    overflowWrap: 'break-word',
                  }}
                >
                  {step.path}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>

      <div
        style={{
          marginTop: '0.85rem',
          paddingTop: '0.75rem',
          borderTop: `1px solid ${LIGHT_CARD.panelBorder}`,
          display: 'flex',
          gap: '0.55rem',
          alignItems: 'flex-start',
        }}
      >
        <Info
          size={14}
          color={LIGHT_CARD.mutedInk}
          aria-hidden="true"
          style={{ flexShrink: 0, marginTop: '2px' }}
        />
        <p style={{ margin: 0, fontSize: '0.74rem', color: LIGHT_CARD.mutedInk, lineHeight: 1.55 }}>
          {walkthrough.fallback}{' '}
          <a
            href={walkthrough.docsUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              color: FINANCIAL_TAB_ACCENT,
              textDecoration: 'none',
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            {walkthrough.docsLabel} <ExternalLink size={10} style={{ display: 'inline' }} />
          </a>
        </p>
      </div>
    </section>
  );
}

export default ConnectWalkthrough;
