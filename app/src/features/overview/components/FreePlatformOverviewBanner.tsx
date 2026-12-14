import React, { useCallback, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router';
import { Layers, MapPin, Rocket, Sparkles, Users, X } from 'lucide-react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useStripeCheckout } from '@hooks/useStripeCheckout';

export interface FreePlatformOverviewBannerProps {
  nonprofitId: string;
}

const dismissKey = (nonprofitId: string) => `mlf.freeBanner.dismissed.${nonprofitId}`;

const readDismissed = (nonprofitId: string): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(dismissKey(nonprofitId)) === '1';
  } catch {
    return false;
  }
};

/**
 * Free-plan context as a thin strip pinned to the top of the workspace surface.
 * It sits as an overlay (absolutely positioned) so the workspace columns — including
 * the Phil rail — run all the way to the top. Hovering (or focusing) the strip drops
 * down the full upgrade prompt; the drop-down can be dismissed for the session.
 */
const FreePlatformOverviewBanner = ({ nonprofitId }: FreePlatformOverviewBannerProps) => {
  const navigate = useNavigate();
  const { isFree, isDemoMode } = useWorkspace() as { isFree: boolean; isDemoMode: boolean };
  const { redirectToCheckout, isRedirecting } = useStripeCheckout(nonprofitId);

  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(() => readDismissed(nonprofitId));

  const dismiss = useCallback(() => {
    setDismissed(true);
    setExpanded(false);
    try {
      window.localStorage.setItem(dismissKey(nonprofitId), '1');
    } catch {
      /* non-fatal: dismissal simply won't persist across reloads */
    }
  }, [nonprofitId]);

  if (!isFree || isDemoMode || dismissed) return null;

  return (
    <div
      // Overlay wrapper: no layout height, only the strip/drop-down is interactive.
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 50,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        style={{ pointerEvents: 'auto', width: '100%', position: 'relative' }}
      >
        {/* Thin always-visible strip */}
        <button
          type="button"
          aria-expanded={expanded}
          aria-label="Free plan — view upgrade options"
          onFocus={() => setExpanded(true)}
          onClick={() => setExpanded((v) => !v)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.4rem',
            width: '100%',
            height: '14px',
            border: 'none',
            borderRadius: '0 0 0 0',
            background: 'linear-gradient(135deg, #D4AF37 0%, #E8C547 60%, #D4AF37 100%)',
            color: '#5a4708',
            fontSize: '0.6rem',
            fontWeight: 900,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(134, 112, 44, 0.18)',
          }}
        >
          <Sparkles size={11} color="#5a4708" />
          Free plan
        </button>

        {/* Drop-down: full upgrade prompt, revealed on hover/focus */}
        <AnimatePresence>
          {expanded ? (
            <motion.section
              key="free-plan-dropdown"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              style={{
                position: 'absolute',
                top: '14px',
                left: 0,
                right: 0,
                margin: '0 auto',
                maxWidth: '960px',
                borderRadius: '0 0 18px 18px',
                padding: '1.2rem 1.4rem',
                background:
                  'linear-gradient(135deg, rgba(250,246,235,0.99) 0%, #ffffff 55%, rgba(255,255,255,0.98) 100%)',
                border: '1px solid rgba(212, 175, 55, 0.32)',
                borderTop: 'none',
                boxShadow: '0 20px 46px rgba(134, 112, 44, 0.16)',
              }}
            >
              <button
                type="button"
                onClick={dismiss}
                aria-label="Dismiss upgrade banner"
                style={{
                  position: 'absolute',
                  top: '0.7rem',
                  right: '0.7rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '26px',
                  height: '26px',
                  borderRadius: '8px',
                  border: '1px solid rgba(17, 24, 39, 0.1)',
                  background: '#fff',
                  color: '#6b7280',
                  cursor: 'pointer',
                }}
              >
                <X size={14} />
              </button>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: '1.25rem',
                }}
              >
                <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      fontSize: '0.65rem',
                      fontWeight: 900,
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      color: '#9A7A18',
                      marginBottom: '0.45rem',
                    }}
                  >
                    <Sparkles size={14} color="#C9A227" />
                    Mind Light · Free platform
                  </div>
                  <h2
                    style={{
                      margin: 0,
                      fontSize: 'clamp(1.1rem, 2.2vw, 1.4rem)',
                      fontWeight: 900,
                      color: '#111827',
                      letterSpacing: '-0.03em',
                      lineHeight: 1.2,
                    }}
                  >
                    Your workspace is live on the free plan
                  </h2>
                  <p
                    style={{
                      margin: '0.5rem 0 0',
                      fontSize: '0.86rem',
                      lineHeight: 1.55,
                      color: '#4b5563',
                      maxWidth: '620px',
                    }}
                  >
                    You have a full Mind Light account with core tools: organization profile, donor
                    basics, map presence, and grant discovery browsing. Upgrade to Pro when you are
                    ready for campaigns, programs, Phil AI grant writing, financials, and deeper
                    team workflows: same workspace, more capacity.
                  </p>
                  <ul
                    style={{
                      margin: '0.85rem 0 0',
                      padding: 0,
                      listStyle: 'none',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '0.5rem 1.25rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      color: '#374151',
                    }}
                  >
                    <li style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <MapPin size={14} color="#059669" /> Map and profile
                    </li>
                    <li style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Users size={14} color="#2563EB" /> Donor workspace basics
                    </li>
                    <li style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Layers size={14} color="#7c3aed" /> Grant catalog (browse)
                    </li>
                  </ul>
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                    flex: '0 0 auto',
                    minWidth: 'min(100%, 200px)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => redirectToCheckout('pro')}
                    disabled={isRedirecting}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.45rem',
                      padding: '0.72rem 1.1rem',
                      borderRadius: '12px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #D4AF37 0%, #E8C547 100%)',
                      color: '#111',
                      fontSize: '0.78rem',
                      fontWeight: 900,
                      letterSpacing: '0.04em',
                      cursor: isRedirecting ? 'wait' : 'pointer',
                      boxShadow: '0 8px 20px rgba(212, 175, 55, 0.25)',
                    }}
                  >
                    <Rocket size={16} />
                    {isRedirecting ? 'Redirecting…' : 'Upgrade to Pro'}
                  </button>
                  <button
                    type="button"
                    // /pricing was parked on 2026-10-04; plans live in workspace billing,
                    // the same door TrialBanner uses.
                    onClick={() => navigate('/dashboard/billing')}
                    style={{
                      padding: '0.6rem 1rem',
                      borderRadius: '10px',
                      border: '1px solid rgba(17, 24, 39, 0.12)',
                      background: '#fff',
                      color: '#374151',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Compare plans
                  </button>
                </div>
              </div>
            </motion.section>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default FreePlatformOverviewBanner;
