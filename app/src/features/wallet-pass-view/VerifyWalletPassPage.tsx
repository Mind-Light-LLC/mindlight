import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ShieldCheck, Smartphone, TriangleAlert } from 'lucide-react';
import Modal from '@components/ui/Modal';
import { LoadedWalletPassCard } from './LoadedWalletPassCard';
import { fetchPublicWalletPass, type PublicWalletPassFetchOutcome } from './publicPassClient';

const SHELL_STYLE: React.CSSProperties = {
  minHeight: '100dvh',
  width: '100%',
  boxSizing: 'border-box',
  background: 'radial-gradient(circle at 50% 0%, #1d1912 0%, #090a0f 65%)',
  color: '#f8fafc',
  fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', sans-serif",
  padding: '24px 16px 40px',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
};

export function VerifyWalletPassPage(): JSX.Element {
  const { platform = 'apple', serial = '' } = useParams<{ platform?: string; serial?: string }>();
  const [state, setState] = useState<PublicWalletPassFetchOutcome | { readonly kind: 'loading' }>({
    kind: 'loading',
  });
  const [reloadTick, setReloadTick] = useState(0);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    setState({ kind: 'loading' });
    void fetchPublicWalletPass(serial, ctrl.signal).then((outcome) => {
      if (!ctrl.signal.aborted) setState(outcome);
    });
    return () => ctrl.abort();
  }, [serial, reloadTick]);

  const handleCopyPassLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  }, []);

  const walletLabel = platform === 'google' ? 'Google Wallet' : 'Apple Wallet';

  return (
    <main aria-label="Mind Light Wallet Pass" style={SHELL_STYLE}>
      <div style={{ width: '100%', maxWidth: 400 }}>
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 18,
          }}
        >
          <Link
            to="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              minHeight: 44,
              color: '#f8fafc',
              textDecoration: 'none',
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: '0.04em',
            }}
          >
            <img src="/favicon.png" alt="" width={22} height={22} style={{ borderRadius: 6 }} />
            <span>MIND LIGHT</span>
          </Link>
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 700,
              color: '#d4af37',
              background: 'rgba(212, 175, 55, 0.14)',
              border: '1px solid rgba(212, 175, 55, 0.32)',
              borderRadius: 999,
              padding: '5px 12px',
            }}
          >
            {walletLabel}
          </span>
        </header>

        {state.kind === 'loading' && (
          <section
            aria-busy="true"
            aria-live="polite"
            style={{
              borderRadius: 22,
              background: '#13151e',
              border: '1px solid #262a38',
              padding: '36px 24px',
              textAlign: 'center',
            }}
          >
            <h1 style={{ fontSize: 18, margin: '0 0 8px' }}>Loading your Mind Light pass...</h1>
            <p style={{ fontSize: 13.5, color: '#94a3b8', margin: 0 }}>
              Verifying active eligibility and walk-up QR token.
            </p>
          </section>
        )}

        {state.kind === 'confidential' && (
          <section
            role="status"
            style={{
              borderRadius: 22,
              background: '#13151e',
              border: '1px solid #334155',
              padding: '28px 22px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#d4af37' }}>
              <ShieldCheck size={22} aria-hidden="true" />
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em' }}>
                PRIVACY PROTECTED
              </span>
            </div>
            <h1 style={{ fontSize: 20, margin: '10px 0 8px' }}>Protected Household Record</h1>
            <p style={{ fontSize: 14, lineHeight: 1.55, color: '#cbd5e1', margin: 0 }}>
              For your safety and privacy, mobile Wallet passes are disabled on confidential
              household and program records. Please check in directly with your program coordinator.
            </p>
          </section>
        )}

        {state.kind === 'not_found' && (
          <section
            role="status"
            style={{
              borderRadius: 22,
              background: '#13151e',
              border: '1px solid #334155',
              padding: '28px 22px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#fcd34d' }}>
              <TriangleAlert size={22} aria-hidden="true" />
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.06em' }}>
                PASS NOT FOUND
              </span>
            </div>
            <h1 style={{ fontSize: 20, margin: '10px 0 8px' }}>We could not find this pass</h1>
            <p style={{ fontSize: 14, lineHeight: 1.55, color: '#cbd5e1', margin: 0 }}>
              Check the link in your iMessage thread with Phil, or text Phil &quot;send my
              pass&quot; to receive your active card.
            </p>
          </section>
        )}

        {state.kind === 'error' && (
          <section
            role="alert"
            style={{
              borderRadius: 22,
              background: '#13151e',
              border: '1px solid #475569',
              padding: '28px 22px',
            }}
          >
            <h1 style={{ fontSize: 19, margin: '0 0 8px' }}>Could not load pass</h1>
            <p style={{ fontSize: 14, color: '#cbd5e1', margin: '0 0 16px' }}>{state.message}</p>
            <button
              type="button"
              onClick={() => setReloadTick((n) => n + 1)}
              style={{
                minHeight: 44,
                padding: '0 18px',
                borderRadius: 12,
                border: 0,
                background: '#d4af37',
                color: '#090a0f',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Try Again
            </button>
          </section>
        )}

        {state.kind === 'loaded' && (
          <LoadedWalletPassCard
            pass={state.pass}
            walletLabel={walletLabel}
            copied={copied}
            onCopyLink={handleCopyPassLink}
            onOpenWalletModal={() => setWalletModalOpen(true)}
          />
        )}
      </div>

      <Modal
        isOpen={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        size="sm"
        variant="default"
      >
        <Modal.Header
          title={`Save to ${walletLabel} or iPhone`}
          icon={Smartphone}
          onClose={() => setWalletModalOpen(false)}
        />
        <Modal.Body>
          <p style={{ fontSize: 14, lineHeight: 1.55, margin: '0 0 12px' }}>
            Your walk-up QR code on this card is live and ready for pantry or program check-in right
            now.
          </p>
          <ol style={{ fontSize: 13.5, lineHeight: 1.6, paddingLeft: 20, margin: 0 }}>
            <li>
              In Safari on iPhone, tap the <strong>Share</strong> button at the bottom of the
              screen.
            </li>
            <li>
              Tap <strong>Add to Home Screen</strong> to pin your pass as a one-tap icon.
            </li>
            <li>
              Text Phil <strong>&quot;send my pass&quot;</strong> anytime in iMessage to pull this
              card back up.
            </li>
          </ol>
        </Modal.Body>
        <Modal.Footer align="end">
          <button
            type="button"
            onClick={() => setWalletModalOpen(false)}
            style={{
              minHeight: 44,
              padding: '0 18px',
              borderRadius: 10,
              border: 0,
              background: '#d4af37',
              color: '#090a0f',
              fontWeight: 700,
              fontSize: 13.5,
              cursor: 'pointer',
            }}
          >
            Done
          </button>
        </Modal.Footer>
      </Modal>
    </main>
  );
}
