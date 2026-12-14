import React from 'react';
import walletStyles from './appleWalletPass.module.css';
import shellStyles from './landingShell.module.css';
import type { WalletPassSpec } from './positionPersonasData';

function PassQrSvg(): JSX.Element {
  return (
    <svg width="84" height="84" viewBox="0 0 29 29" aria-hidden="true" style={{ display: 'block' }}>
      <rect width="29" height="29" fill="#ffffff" />
      <path
        fill="#09090b"
        d="M2 2h7v7H2zm1 1v5h5V3zm1 1h3v3H4zm16-2h7v7h-7zm1 1v5h5V3zm1 1h3v3h-3zM2 20h7v7H2zm1 1v5h5v-5zm1 1h3v3H4zm7-18h2v2h-2zm3 0h2v3h-2zm-3 4h3v2h-3zm5 1h2v2h-2zm-10 3h2v3H6zm3 0h3v2H9zm4 0h2v4h-2zm3 1h3v2h-3zm4-1h2v3h-2zm3 0h2v2h-2zM2 14h3v2H2zm4 2h3v2H6zm5-1h2v3h-2zm3 2h4v2h-4zm5-1h2v3h-2zm3 0h4v2h-4zm-11 4h2v3h-2zm3 1h3v2h-3zm4-1h2v2h-2zm3 1h3v3h-3zm-8 4h4v2h-4zm6 0h2v2h-2zm3 1h2v1h-2z"
      />
    </svg>
  );
}

/** Authentic Apple Wallet `.pkpass` inline attachment bubble inside iMessage. */
export function InlineWalletAttachment({
  wallet,
  onOpen,
}: {
  wallet: WalletPassSpec;
  onOpen: () => void;
}): JSX.Element {
  return (
    <button
      type="button"
      data-testid="inline-wallet-pass"
      onClick={onOpen}
      style={{
        width: '92%',
        padding: 0,
        border: 0,
        background: 'transparent',
        textAlign: 'left',
        cursor: 'pointer',
      }}
    >
      <div
        style={{
          borderRadius: 16,
          overflow: 'hidden',
          background: `linear-gradient(160deg, ${wallet.accentFrom} 0%, ${wallet.accentTo} 100%)`,
          color: '#ffffff',
          boxShadow: '0 10px 24px rgba(9, 9, 11, 0.22)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
        }}
      >
        <div
          style={{
            padding: '10px 12px 8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <img src="/images/mind-light-mark-white.png" alt="" style={{ width: 15, height: 15 }} />
            <span
              style={{
                fontSize: 9.5,
                fontWeight: 700,
                letterSpacing: '0.07em',
                color: wallet.accentText,
              }}
            >
              {wallet.badge}
            </span>
          </span>
          <span style={{ fontSize: 9.5, fontWeight: 600, color: 'rgba(255,255,255,0.7)' }}>
            Wallet
          </span>
        </div>

        <div
          style={{
            padding: '10px 12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div className={walletStyles.fieldKicker}>{wallet.primaryLabel}</div>
            <div
              className={shellStyles.mlSerif}
              style={{ fontSize: 15, fontWeight: 600, marginTop: 1, color: '#ffffff' }}
            >
              {wallet.primaryValue}
            </div>
            <div style={{ fontSize: 10, color: 'rgba(244,244,245,0.82)', marginTop: 3 }}>
              {wallet.secondaryValue}
            </div>
            <div style={{ fontSize: 9.5, color: wallet.accentText, marginTop: 2, fontWeight: 600 }}>
              {wallet.footerLeft}
            </div>
          </div>
          <div
            style={{
              background: '#ffffff',
              borderRadius: 8,
              padding: 4,
              alignSelf: 'center',
              flexShrink: 0,
            }}
          >
            <svg width="40" height="40" viewBox="0 0 29 29" aria-hidden="true">
              <rect width="29" height="29" fill="#ffffff" />
              <path
                fill="#09090b"
                d="M2 2h7v7H2zm1 1v5h5V3zm1 1h3v3H4zm16-2h7v7h-7zm1 1v5h5V3zm1 1h3v3h-3zM2 20h7v7H2zm1 1v5h5v-5zm1 1h3v3H4zm9-17h3v3h-3zm4 4h3v3h-3zm-5 5h4v4h-4zm7 4h4v4h-4z"
              />
            </svg>
          </div>
        </div>

        <div
          style={{
            padding: '8px 12px',
            background: '#09090b',
            borderTop: '1px solid rgba(255, 255, 255, 0.14)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 10.5,
            fontWeight: 600,
            color: '#ffffff',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              aria-hidden="true"
              style={{
                width: 14,
                height: 11,
                borderRadius: 3,
                background: 'linear-gradient(180deg, #38bdf8 0%, #22c55e 48%, #f59e0b 100%)',
                display: 'inline-block',
              }}
            />
            <span>Add to Apple Wallet</span>
          </span>
          <span aria-hidden="true" style={{ color: 'rgba(255,255,255,0.65)' }}>
            ›
          </span>
        </div>
      </div>
    </button>
  );
}

/** Full authentic iOS Apple Wallet sheet inside the iPhone screen. */
export function AppleWalletPassCard({
  wallet,
  onDone,
}: {
  wallet: WalletPassSpec;
  onDone: () => void;
}): JSX.Element {
  return (
    <div data-testid="iphone-wallet-view" className={walletStyles.walletSheet}>
      <div className={walletStyles.statusBar}>
        <span>9:41</span>
        <div aria-hidden="true" className={walletStyles.island} />
        <span>5G</span>
      </div>

      <div className={walletStyles.actionRow}>
        <button type="button" onClick={onDone} className={walletStyles.doneBtn}>
          Done
        </button>
        <span aria-hidden="true" className={walletStyles.moreCircle}>
          •••
        </span>
      </div>

      <div
        className={walletStyles.passCard}
        style={{
          background: `radial-gradient(130% 65% at 18% 0%, rgba(255,255,255,0.16) 0%, transparent 56%), linear-gradient(168deg, ${wallet.accentFrom} 0%, ${wallet.accentTo} 100%)`,
        }}
      >
        <div aria-hidden="true" className={walletStyles.passNotch} />

        <div className={walletStyles.passHeader}>
          <div className={walletStyles.passBrand}>
            <div className={walletStyles.passLogoBox}>
              <img
                src="/images/mind-light-mark-white.png"
                alt=""
                style={{ width: 15, height: 15, objectFit: 'contain' }}
              />
            </div>
            <span className={walletStyles.passBadgeText}>{wallet.badge}</span>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className={walletStyles.fieldKicker}>PASS</div>
            <div style={{ fontSize: 10, fontWeight: 700, color: wallet.accentText }}>
              {wallet.footerRight}
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'left', marginTop: 10 }}>
          <div className={walletStyles.fieldKicker}>{wallet.primaryLabel}</div>
          <div className={walletStyles.primaryVal}>{wallet.primaryValue}</div>
          <div className={walletStyles.holderLine}>{wallet.holder}</div>
        </div>

        <div className={walletStyles.fieldGrid}>
          <div>
            <div className={walletStyles.fieldKicker}>{wallet.secondaryLabel}</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, marginTop: 2, color: '#ffffff' }}>
              {wallet.secondaryValue}
            </div>
          </div>
          <div>
            <div className={walletStyles.fieldKicker}>STATUS</div>
            <div
              style={{ fontSize: 11.5, fontWeight: 700, color: wallet.accentText, marginTop: 2 }}
            >
              {wallet.footerLeft}
            </div>
          </div>
        </div>

        <div className={walletStyles.qrCard}>
          <PassQrSvg />
          <span className={walletStyles.qrSerial}>{wallet.serial}</span>
        </div>
      </div>

      <div className={walletStyles.footerStack}>
        <div aria-hidden="true" className={walletStyles.peekingPass} />
        <div aria-hidden="true" className={walletStyles.homeBar} />
      </div>
    </div>
  );
}
