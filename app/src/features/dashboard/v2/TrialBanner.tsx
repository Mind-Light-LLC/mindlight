import React from 'react';
import { motion } from 'framer-motion';
import { Zap, Clock, ChevronRight, X } from 'lucide-react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useNavigate } from 'react-router';

/**
 * TrialBanner - Displayed at the top of the dashboard for organizations in a Pro trial.
 * Drives awareness and conversion to the paid Pro tier.
 *
 * It used to be a hardcoded `#1a1a1a -> #2a2a2a` slab with `#fff` / `#aaa` /
 * `#666` text: a second theme sitting inside the first, exactly like the
 * `AuditTrailCallout` slab that was fixed for the same reason. Every colour now
 * comes from the scene token contract instead.
 *
 * GROUND AND INK COME FROM THE SAME ARM, and that constraint picks the tokens.
 * The banner renders inside the frame div, so it resolves against the
 * `[data-dashboard-warm-paper]` arm, and that arm declares `bg-surface` and
 * `text-primary` in BOTH scenes. It does NOT declare `surface-elevated`, so
 * that name falls through to `:root[data-ml-scene='evening']` and comes back
 * `#241d12` while `text-primary` is still the warm-paper `#1a1a17`: near-black
 * ink on a near-black slab. Pairing two tokens that are not declared in the
 * same arms is the whole failure mode here, so do not reach for
 * `surface-elevated` / `surface-muted` / `bg-muted` in this subtree.
 */
const TrialBanner = () => {
  const { isTrialActive, trialDaysRemaining, isAdminOrFounder } = useWorkspace() as {
    isTrialActive: boolean;
    trialDaysRemaining: number;
    isAdminOrFounder: boolean;
  };
  const navigate = useNavigate();
  const [isVisible, setIsVisible] = React.useState(true);

  if (!isTrialActive || !isVisible) return null;

  const gold = 'var(--ml-color-accent-gold, #8b6c2f)';
  const goldSoft = 'var(--ml-color-accent-gold-soft, rgba(212, 175, 55, 0.12))';
  const ink = 'var(--ml-color-text-primary, #111827)';
  const muted = 'var(--ml-color-text-muted, #64748b)';

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      style={{
        // Plain ground, no gold wash. A `goldSoft` overlay under the text cost
        // about 0.6 of contrast ratio and pushed the quiet elements under 4.5:1
        // in the evening arm. Gold stays on the icon chip, which holds no text.
        background: 'var(--ml-color-bg-surface, #f6f5f1)',
        color: ink,
        padding: '0.6rem 1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1.5rem',
        position: 'relative',
        zIndex: 100,
        borderBottom: '1px solid var(--ml-color-border-strong, rgba(28, 28, 24, 0.1))',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
        <div
          style={{
            background: goldSoft,
            border: '1px solid var(--ml-color-border-subtle, rgba(28, 28, 24, 0.06))',
            padding: '0.35rem',
            borderRadius: '8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Zap size={14} style={{ color: gold }} fill="currentColor" aria-hidden />
        </div>
        <span style={{ fontSize: '0.85rem', fontWeight: '600' }}>
          Mind Light <span style={{ color: gold, fontWeight: 700 }}>Pro Trial</span> Active
        </span>
      </div>

      <div
        style={{
          height: '14px',
          width: '1px',
          background: 'var(--ml-color-border-strong, rgba(28, 28, 24, 0.1))',
        }}
      />

      {/* The countdown carries full ink, not `muted`. It is the one number a
          founder actually reads off this strip, and the warm-paper muted token
          lands at 4.47:1 in the evening arm, which is under AA for text this
          size. The clock glyph stays quiet. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: ink }}>
        <Clock size={14} style={{ color: muted }} aria-hidden />
        <span style={{ fontSize: '0.8rem' }}>
          {trialDaysRemaining} day{trialDaysRemaining !== 1 ? 's' : ''} remaining
        </span>
      </div>

      {isAdminOrFounder && (
        <motion.button
          whileHover={{ scale: 1.02, x: 2 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => navigate('/dashboard/billing')}
          style={{
            background: 'transparent',
            border: `1px solid ${gold}`,
            padding: '0.3rem 0.8rem',
            borderRadius: '20px',
            color: gold,
            fontSize: '0.75rem',
            fontWeight: '700',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem',
            marginLeft: '0.5rem',
          }}
        >
          Upgrade Now <ChevronRight size={14} aria-hidden />
        </motion.button>
      )}

      <button
        onClick={() => setIsVisible(false)}
        aria-label="Dismiss trial banner"
        style={{
          position: 'absolute',
          right: '1rem',
          background: 'none',
          border: 'none',
          color: muted,
          cursor: 'pointer',
          padding: '0.25rem',
          display: 'flex',
          alignItems: 'center',
        }}
      >
        <X size={14} aria-hidden />
      </button>
    </motion.div>
  );
};

export default TrialBanner;
