import React from 'react';
import { ClipboardList, ScrollText } from 'lucide-react';
import { SettingsCtaButton } from '../settingsUi';
import { SETTINGS_THEME as T } from '../../shell';

export type AuditTrailCalloutProps = {
  /** Set when the viewer may open the org-wide audit ledger tab. */
  onViewLedger?: () => void;
};

/**
 * The one deliberately-emphatic block on the Configuration tab: immutability is
 * the claim this panel is making, so it gets a surface of its own.
 *
 * It used to be a `#1a1a1a` slab with `#fff` / `#999` text, which was a second
 * hardcoded theme sitting inside the first. In the evening scene it was a black
 * rectangle inside a white one. It now lifts off the surrounding card with the
 * gold-soft accent wash, so it reads as emphasis in both scenes instead of
 * being its own colour scheme.
 */
export const AuditTrailCallout: React.FC<AuditTrailCalloutProps> = ({ onViewLedger }) => (
  <div
    style={{
      background: T.goldSoft,
      border: `1px solid ${T.borderStrong}`,
      borderRadius: 16,
      padding: '1.35rem',
      display: 'flex',
      gap: '1.15rem',
      alignItems: 'center',
      flexWrap: 'wrap',
    }}
  >
    <div
      style={{
        width: 48,
        height: 48,
        borderRadius: 14,
        background: T.surface,
        border: `1px solid ${T.borderSubtle}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <ClipboardList size={24} style={{ color: T.gold }} aria-hidden />
    </div>
    <div style={{ flex: '1 1 260px', minWidth: 0 }}>
      <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: T.ink, margin: 0 }}>
        Immutable audit trails
      </h4>
      <p
        style={{
          fontSize: '0.8rem',
          color: T.muted,
          lineHeight: 1.6,
          margin: '0.35rem 0 0',
        }}
      >
        Every action Phil takes is logged in a tamper-proof audit log. See what was generated, what
        data was accessed, who deleted what, and how reasoning was constructed.
      </p>
    </div>
    {onViewLedger && (
      <SettingsCtaButton
        type="button"
        variant="secondary"
        size="compact"
        onClick={onViewLedger}
        icon={<ScrollText size={14} aria-hidden />}
      >
        View audit ledger
      </SettingsCtaButton>
    )}
  </div>
);
