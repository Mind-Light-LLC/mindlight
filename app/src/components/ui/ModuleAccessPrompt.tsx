import React from 'react';
import { redirectToClaimPage } from '@lib/claimFlow';

export interface ModuleAccessPromptProps {
  /** Display name of the workspace module, e.g. "Grant Orchestrator". */
  module: string;
  /** One-line, honest description of what the module does. */
  tagline?: string;
  /** Attribution source forwarded to the claim flow. */
  source?: string;
}

const FONT = '"Manrope", sans-serif';

/**
 * Shown to anonymous visitors and non-members where a workspace module would
 * otherwise render. Replaces the old "Interactive Sandbox" DemoExplainer
 * mockups: no fabricated before/after copy, no stale price, just an honest
 * prompt to sign in or claim the org.
 */
function ModuleAccessPrompt({
  module,
  tagline,
  source = 'module_prompt',
}: ModuleAccessPromptProps) {
  return (
    <div
      data-testid="module-access-prompt"
      style={{
        maxWidth: '460px',
        margin: '4rem auto',
        padding: '2.5rem',
        textAlign: 'center',
        background: 'var(--ml-color-surface-card, #ffffff)',
        border: '1px solid var(--ml-color-border-subtle, rgba(15, 23, 42, 0.08))',
        borderRadius: '16px',
        boxShadow: 'var(--ml-shadow-soft, 0 8px 30px rgba(15, 23, 42, 0.04))',
        fontFamily: FONT,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
        alignItems: 'center',
      }}
    >
      <h2
        style={{
          fontSize: '1.4rem',
          fontWeight: 800,
          color: 'var(--ml-color-text-primary, #111827)',
          margin: 0,
        }}
      >
        {module}
      </h2>
      {tagline ? (
        <p
          style={{
            fontSize: '0.92rem',
            lineHeight: 1.55,
            color: 'var(--ml-color-text-muted, #4b5563)',
            margin: 0,
          }}
        >
          {tagline}
        </p>
      ) : null}
      <p
        style={{
          fontSize: '0.85rem',
          color: 'var(--ml-color-text-muted, #6b7280)',
          margin: '0.25rem 0 0.75rem',
        }}
      >
        Sign in or claim your nonprofit to use this workspace.
      </p>
      <button
        type="button"
        onClick={() => redirectToClaimPage({ source })}
        style={{
          padding: '0.7rem 1.75rem',
          // Gold as a FILL, so the label tracks the accent rather than the ground:
          // the evening gold is light and near-black ink is what reads on it.
          background: 'var(--ml-color-accent-gold, #D4AF37)',
          color: 'var(--ml-color-accent-gold-ink, #0a0a0a)',
          border: 'none',
          borderRadius: '50px',
          fontSize: '0.92rem',
          fontWeight: 800,
          cursor: 'pointer',
          fontFamily: FONT,
        }}
      >
        Claim your nonprofit
      </button>
    </div>
  );
}

export default ModuleAccessPrompt;
