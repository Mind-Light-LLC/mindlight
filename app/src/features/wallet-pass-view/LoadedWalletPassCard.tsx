import React from 'react';
import { CheckCircle2, Copy, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { PublicWalletPassPayload } from './publicPassClient';

function statusConfig(status: PublicWalletPassPayload['status']): {
  label: string;
  accent: string;
  bg: string;
} {
  if (status === 'revoked') {
    return { label: 'PASS REVOKED', accent: '#fca5a5', bg: 'rgba(239, 68, 68, 0.16)' };
  }
  if (status === 'expired') {
    return { label: 'PASS EXPIRED', accent: '#fcd34d', bg: 'rgba(245, 158, 11, 0.16)' };
  }
  return { label: 'VERIFIED ACTIVE', accent: '#6ee7b7', bg: 'rgba(16, 185, 129, 0.16)' };
}

export function LoadedWalletPassCard({
  pass,
  walletLabel,
  copied,
  onCopyLink,
  onOpenWalletModal,
}: {
  readonly pass: PublicWalletPassPayload;
  readonly walletLabel: string;
  readonly copied: boolean;
  readonly onCopyLink: () => Promise<void>;
  readonly onOpenWalletModal: () => void;
}): JSX.Element {
  const badge = statusConfig(pass.status);
  const qrPayload = `mindlight://pass/${pass.serial}?token=${pass.opaquePassToken}`;

  return (
    <article
      data-testid="wallet-pass-card"
      style={{
        borderRadius: 24,
        background: 'linear-gradient(165deg, #1b1922 0%, #101219 55%, #17140d 100%)',
        border: '1px solid rgba(212, 175, 55, 0.34)',
        boxShadow: '0 26px 54px rgba(0, 0, 0, 0.65)',
        padding: '20px 20px 22px',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span
          style={{
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: '0.08em',
            color: '#d4af37',
            textTransform: 'uppercase',
          }}
        >
          {pass.organizationName}
        </span>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            fontSize: 10.5,
            fontWeight: 800,
            letterSpacing: '0.06em',
            color: badge.accent,
            background: badge.bg,
            padding: '4px 10px',
            borderRadius: 999,
          }}
        >
          <CheckCircle2 size={12} aria-hidden="true" />
          {badge.label}
        </span>
      </div>

      <div>
        <div
          style={{
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: '0.09em',
            color: 'rgba(248, 250, 252, 0.56)',
          }}
        >
          RESIDENT PASS HOLDER
        </div>
        <h1
          style={{ fontSize: 28, fontWeight: 700, margin: '4px 0 2px', letterSpacing: '-0.01em' }}
        >
          {pass.holderName}
        </h1>
        <div style={{ fontSize: 13, color: '#cbd5e1' }}>{pass.programs.join(' · ')}</div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 12,
          paddingTop: 14,
          borderTop: '1px solid rgba(255, 255, 255, 0.1)',
        }}
      >
        <div>
          <div style={{ fontSize: 9.5, letterSpacing: '0.08em', color: 'rgba(248,250,252,0.54)' }}>
            HOUSEHOLD
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 3 }}>
            {pass.householdSize} {pass.householdSize === 1 ? 'member' : 'members'}
          </div>
        </div>
        <div>
          <div style={{ fontSize: 9.5, letterSpacing: '0.08em', color: 'rgba(248,250,252,0.54)' }}>
            GOOD THROUGH
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 3 }}>{pass.goodThrough}</div>
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <div style={{ fontSize: 9.5, letterSpacing: '0.08em', color: 'rgba(248,250,252,0.54)' }}>
            ELIGIBILITY TIER
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: '#e2e8f0', marginTop: 3 }}>
            {pass.incomeBand}
          </div>
        </div>
      </div>

      {pass.status === 'active' ? (
        <div
          style={{
            margin: '4px auto 0',
            background: '#ffffff',
            borderRadius: 16,
            padding: '14px 16px 10px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <QRCodeSVG
            value={qrPayload}
            size={168}
            level="M"
            title={`Mind Light check-in QR for ${pass.holderName}`}
          />
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              color: '#1e293b',
              letterSpacing: '0.05em',
            }}
          >
            {pass.serial}
          </span>
        </div>
      ) : (
        <div
          role="status"
          style={{
            borderRadius: 14,
            background: 'rgba(15, 23, 42, 0.72)',
            border: '1px solid rgba(248, 113, 113, 0.35)',
            padding: '14px 16px',
            fontSize: 13,
            color: '#fecaca',
            textAlign: 'center',
          }}
        >
          Walk-up QR check-in is disabled because this pass is {pass.status}. Ask your coordinator
          to renew or reissue your pass.
        </div>
      )}

      {pass.status === 'active' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
          <button
            type="button"
            onClick={onOpenWalletModal}
            style={{
              minHeight: 48,
              borderRadius: 14,
              border: '1px solid rgba(212, 175, 55, 0.55)',
              background: '#090a0f',
              color: '#f8fafc',
              fontWeight: 700,
              fontSize: 14.5,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              cursor: 'pointer',
            }}
          >
            <Smartphone size={17} aria-hidden="true" color="#d4af37" />
            <span>
              {pass.applePkpassConfigured
                ? `Add to ${walletLabel}`
                : `Save Pass to iPhone / ${walletLabel}`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void onCopyLink()}
            style={{
              minHeight: 44,
              borderRadius: 12,
              border: '1px solid rgba(255, 255, 255, 0.14)',
              background: 'rgba(255, 255, 255, 0.05)',
              color: '#cbd5e1',
              fontWeight: 600,
              fontSize: 13,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              cursor: 'pointer',
            }}
          >
            <Copy size={14} aria-hidden="true" />
            <span aria-live="polite">{copied ? 'Pass link copied' : 'Copy pass link'}</span>
          </button>
        </div>
      )}

      <p
        style={{
          fontSize: 11.5,
          lineHeight: 1.45,
          color: 'rgba(203, 213, 225, 0.68)',
          textAlign: 'center',
          margin: 0,
        }}
      >
        Privacy guarantee: this pass stores only your first name, last initial, household count, and
        program eligibility. No address, dollar income, or case notes are included.
      </p>
    </article>
  );
}
