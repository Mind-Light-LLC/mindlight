import { Lock, ShieldCheck, Sparkles } from 'lucide-react';

import { panelStyle, pillStyle } from '../governancePanel.styles';
import { SETTINGS_THEME as T } from '../../../../shell';

export interface GovernanceHeroProps {
  canEdit: boolean;
}

/**
 * The hero overrode `panelStyle`'s background with a hardcoded
 * `rgba(255,255,255,0.95)` gradient and set `#1a1a1a` / `#666` text on it, so
 * it stayed a near-white plate with dark type no matter the scene. The wash is
 * now the gold-soft token over the surface token, which keeps the same warm
 * lift in the morning and goes dark in the evening, and the type reads from
 * ink / muted.
 */
export const GovernanceHero = ({ canEdit }: GovernanceHeroProps) => (
  <div
    style={{
      ...panelStyle,
      background: `linear-gradient(135deg, ${T.goldSoft}, ${T.surface} 55%)`,
    }}
  >
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: '1.5rem',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxWidth: '720px' }}>
        {/* alignSelf, because the parent is a flex COLUMN: a pill left to the
            default `stretch` runs the full 720px of the hero text block. */}
        <div style={{ ...pillStyle(T.goldSoft, T.gold), alignSelf: 'flex-start' }}>
          <ShieldCheck size={14} />
          AI Governance
        </div>
        <h3
          style={{
            fontSize: '1.15rem',
            fontWeight: 800,
            color: T.ink,
            margin: 0,
          }}
        >
          What Phil has done for this organization, read live.
        </h3>
        <p style={{ margin: 0, fontSize: '0.85rem', color: T.muted, lineHeight: 1.7 }}>
          Usage, durable memory, the approval queue, and recent runs come from Phil right now.
          Nothing here is a setting. The controls that change what Phil may do are in Settings, then
          Team: the Phil autonomy level and the Phil quality review opt-out.
        </p>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.6rem',
          alignItems: 'flex-end',
        }}
      >
        <div
          style={pillStyle(
            // Translucent green reads on both grounds; the INK is the status
            // token, which flips (#6ee7a8 evening / #3a7d44 morning). There is
            // no `--ml-color-success-soft`, so the tint stays a literal.
            canEdit ? 'rgba(34,197,94,0.14)' : T.goldSoft,
            canEdit ? 'var(--ml-color-success, #3a7d44)' : T.gold,
          )}
        >
          {canEdit ? <Sparkles size={14} /> : <Lock size={14} />}
          {canEdit ? 'Admin view' : 'View-only for staff'}
        </div>
      </div>
    </div>
  </div>
);
