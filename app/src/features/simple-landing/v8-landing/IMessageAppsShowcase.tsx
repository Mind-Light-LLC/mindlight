import React, { useState, type RefObject } from 'react';
import { ArrowUp, CheckCircle2, Heart, Mic, Plus } from 'lucide-react';
import styles from './heroDevices.module.css';
import secStyles from './landingSections.module.css';
import shellStyles from './landingShell.module.css';

export interface EveryOrgDonateCardProps {
  orgName?: string;
  campaign?: string;
}

/**
 * Authentic iOS 18 LPLinkView rich link preview for an every.org link sent in iMessage.
 * Tapping the card simulates opening the native Apple Pay / Every.org confirmation.
 */
export function EveryOrgDonateCard({
  orgName = 'Oak Street Community Center',
  campaign = 'Autumn Supper & Youth Reading Lab',
}: EveryOrgDonateCardProps): JSX.Element {
  const [donated, setDonated] = useState(false);

  return (
    <button
      type="button"
      onClick={() => setDonated(true)}
      style={{
        width: '86%',
        padding: 0,
        borderRadius: 16,
        overflow: 'hidden',
        border: '1px solid rgba(15, 23, 42, 0.08)',
        background: '#f2f2f7',
        boxShadow: '0 2px 10px rgba(15, 23, 42, 0.06)',
        textAlign: 'left',
        cursor: 'pointer',
        fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
      }}
      data-testid="every-org-imessage-card"
    >
      <div
        style={{
          padding: '12px 12px 11px',
          background:
            'radial-gradient(ellipse at 86% 18%, rgba(16, 185, 129, 0.34) 0%, transparent 56%), linear-gradient(145deg, #0f2922 0%, #15392d 55%, #0e1613 100%)',
          color: '#ffffff',
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
        }}
      >
        <div
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span
              style={{
                width: 16,
                height: 16,
                borderRadius: 4.5,
                background: '#00a372',
                color: '#ffffff',
                display: 'inline-grid',
                placeItems: 'center',
              }}
              aria-hidden="true"
            >
              <Heart size={9.5} fill="#ffffff" />
            </span>
            <span style={{ fontSize: 10, fontWeight: 700 }}>Every.org</span>
          </span>
          <span style={{ fontSize: 8.5, fontWeight: 600, color: '#a7f3d0' }}>
            501(c)(3) · 0% fee
          </span>
        </div>

        <div>
          <div style={{ fontSize: 11.8, fontWeight: 700, lineHeight: 1.2 }}>{orgName}</div>
          <div style={{ fontSize: 9.5, color: 'rgba(236, 253, 245, 0.78)', marginTop: 2 }}>
            {campaign}
          </div>
        </div>
      </div>

      {/* Native Apple LPLinkView footer */}
      <div style={{ padding: '8px 11px', background: '#f2f2f7' }}>
        {donated ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 10,
              fontWeight: 600,
              color: '#059669',
            }}
          >
            <CheckCircle2 size={12} aria-hidden="true" />
            <span>Receipt &amp; Apple Wallet pass sent</span>
          </div>
        ) : (
          <>
            <div style={{ fontSize: 10.4, fontWeight: 600, color: '#1c1c1e', lineHeight: 1.25 }}>
              Donate to {orgName}
            </div>
            <div style={{ fontSize: 9, color: '#8e8e93', marginTop: 1 }}>every.org</div>
          </>
        )}
      </div>
    </button>
  );
}

export interface IMessageBottomBarProps {
  hideComposer: boolean;
  showIMessageApps: boolean;
  canShowWallet: boolean;
  phoneError: string | null;
  inputId: string;
  inputRef: RefObject<HTMLInputElement | null>;
  inputValue: string;
  onInputChange: (val: string) => void;
  onSend: (val: string) => void;
  onOpenWallet: () => void;
}

export function IMessageBottomBar({
  hideComposer,
  canShowWallet,
  phoneError,
  inputId,
  inputRef,
  inputValue,
  onInputChange,
  onSend,
  onOpenWallet,
}: IMessageBottomBarProps): JSX.Element {
  if (hideComposer) {
    return (
      <div
        style={{
          padding: '6px 10px 6px',
          background: 'rgba(249, 249, 251, 0.94)',
          borderTop: '1px solid rgba(15, 23, 42, 0.06)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <button
            type="button"
            aria-label="Open iMessage apps"
            onClick={canShowWallet ? onOpenWallet : undefined}
            className={styles.iosPlusCircle}
            style={{ border: 0, cursor: canShowWallet ? 'pointer' : 'default' }}
          >
            <Plus size={14} />
          </button>
          <div
            style={{
              flex: 1,
              height: 27,
              borderRadius: 999,
              border: '1px solid rgba(60, 60, 67, 0.22)',
              background: '#ffffff',
              padding: '0 9px 0 11px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 11.2,
              color: '#8e8e93',
            }}
          >
            <span>iMessage</span>
            <Mic size={12} aria-hidden="true" />
          </div>
        </div>
        <div aria-hidden="true" className={secStyles.imsgHomeBar} />
      </div>
    );
  }

  return (
    <div className={styles.iosComposerBar}>
      {phoneError ? (
        <p
          role="alert"
          style={{ margin: '0 0 4px', fontSize: 10.5, fontWeight: 700, color: '#b91c1c' }}
        >
          {phoneError}
        </p>
      ) : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend(inputValue);
        }}
        style={{ display: 'flex', alignItems: 'center', gap: 6 }}
      >
        <span className={styles.iosPlusCircle} aria-hidden="true">
          <Plus size={14} />
        </span>
        <label htmlFor={inputId} className={shellStyles.srOnly}>
          Enter your phone number or message
        </label>
        <div className={styles.iosInputPill}>
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            value={inputValue}
            onChange={(e) => onInputChange(e.target.value)}
            placeholder="iMessage"
            style={{
              width: '100%',
              minWidth: 0,
              border: 0,
              outline: 'none',
              background: 'transparent',
              fontSize: 12,
              color: '#09090b',
            }}
          />
          <button type="submit" aria-label="Send" className={styles.iosSendCircle}>
            <ArrowUp size={13} aria-hidden="true" />
          </button>
        </div>
      </form>
      <div aria-hidden="true" className={secStyles.imsgHomeBar} />
    </div>
  );
}
