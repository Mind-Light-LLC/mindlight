import React from 'react';
import { motion } from 'framer-motion';
import { typography, colors } from '@styles/tokens';
import { entranceDrawSec, motionEasing } from '@styles/motionTokens';

export type WorkspaceChromeHeaderProps = {
  title: string;
  subtitle?: string;
  /**
   * Workspace accent hex (from accentForTab(tabId), passed by the caller so this
   * shared chrome stays free of feature imports). Renders the left border and,
   * when omitted, falls back to a neutral border.
   */
  accent?: string;
  /** Right-side slot: status text ("All changes saved") or action buttons. */
  actions?: React.ReactNode;
};

/**
 * Consistent workspace title row across every workspace tab: a Fraunces serif
 * title + subtitle behind a left border in the workspace's own accent color.
 * Generalizes the Discovery Map "Public presence" header pattern.
 */
export function WorkspaceChromeHeader({
  title,
  subtitle,
  accent,
  actions,
}: WorkspaceChromeHeaderProps) {
  return (
    <header
      data-testid="workspace-chrome-header"
      data-ph-safe=""
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: '1rem',
        flexWrap: 'wrap',
        paddingLeft: '0.85rem',
        borderLeft: `3px solid ${accent ?? 'var(--ml-color-border-strong, rgba(26, 26, 23, 0.14))'}`,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', minWidth: 0 }}>
        <h2
          style={{
            margin: 0,
            fontFamily: typography.serif,
            fontSize: typography['2xl'],
            fontWeight: typography.black,
            // Read the theme var so the title flips with the scene (cream on the
            // evening surface, ink on paper) instead of a hardcoded near-black.
            color: `var(--ml-color-text-primary, ${colors.textPrimary})`,
            letterSpacing: typography.tight,
          }}
        >
          {title}
        </h2>
        {subtitle ? (
          <p
            style={{
              margin: '0.2rem 0 0',
              fontSize: typography.base,
              color: `var(--ml-color-text-muted, ${colors.textSecondary})`,
              fontWeight: typography.medium,
              maxWidth: '46rem',
            }}
          >
            {subtitle}
          </p>
        ) : null}
        {accent ? (
          // Accent entrance: the underline draws in as the workspace arrives.
          // Keyed by accent so moving between workspaces redraws it in the new
          // color; re-renders inside one workspace leave it still.
          <motion.div
            key={accent}
            aria-hidden
            initial={{ width: 0, opacity: 0.6 }}
            animate={{ width: 128, opacity: 1 }}
            transition={{ duration: entranceDrawSec, ease: motionEasing }}
            style={{ height: 3, borderRadius: 2, background: accent, marginTop: '0.4rem' }}
          />
        ) : null}
      </div>
      {actions ? (
        <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          {actions}
        </div>
      ) : null}
    </header>
  );
}
