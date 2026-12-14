/**
 * The four side panels of the event detail view: fundraiser progress, active
 * raffles, the public link, and the asset grid.
 *
 * Split out of `EventManagerComponents.tsx` on 2026-08-25 when the detail view
 * moved into the Events feature. All four painted `background: '#fff'` with
 * `rgba(0,0,0,0.06)` hairlines, which is the exact pair the workspace token
 * module was written to eliminate: a good card on warm paper, and a white slab
 * with invisible borders on the evening ground.
 */
import React from 'react';
// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import { FaPlus, FaPaperPlane } from 'react-icons/fa';

import { useToast } from '@components/ui/Toast';
import { radius, typography } from '@styles/tokens';

import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';
import type {
  FundraiserProgressProps,
  ActiveRafflesProps,
  PublicEventLinkProps,
  EventAssetsProps,
} from './EventManagerComponents.types';

/** The shared panel shell, so four panels cannot drift apart again. */
const panelStyle: React.CSSProperties = {
  background: T.card,
  border: `1px solid ${T.borderSubtle}`,
  padding: '1.5rem',
  borderRadius: radius['2xl'],
};

/** The shared panel heading. */
const headingStyle: React.CSSProperties = {
  fontSize: typography.xs,
  color: T.muted,
  fontWeight: '700',
  margin: '0 0 0.75rem',
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
};

export const FundraiserProgress = ({ grossSales, fundraiserGoal }: FundraiserProgressProps) => (
  <div style={panelStyle}>
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '1rem',
      }}
    >
      <h4 style={{ ...headingStyle, margin: 0 }}>Fundraiser Progress</h4>
      <span style={{ fontSize: typography.base, fontWeight: '700', color: T.ink }}>
        ${grossSales.toLocaleString()}{' '}
        <span style={{ color: T.faint, fontWeight: '500' }}>
          / ${fundraiserGoal.toLocaleString()}
        </span>
      </span>
    </div>
    <div
      style={{
        height: '6px',
        background: T.inkWash,
        borderRadius: '3px',
        overflow: 'hidden',
      }}
    >
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${Math.min((grossSales / fundraiserGoal) * 100, 100)}%` }}
        transition={{ duration: 1, ease: 'easeOut' }}
        style={{
          height: '100%',
          // The gold is scene-aware; the old literal gradient (#D4AF37 -> #F0D060)
          // was a fixed light-arm pair that glared on the evening ground.
          background: `linear-gradient(90deg, ${T.gold}, ${T.goldSoft})`,
          borderRadius: '3px',
        }}
      />
    </div>
  </div>
);

export const ActiveRaffles = ({ raffleItems, drawRaffleWinner }: ActiveRafflesProps) => (
  <div style={panelStyle}>
    <h4 style={{ ...headingStyle, margin: '0 0 1rem' }}>Active Raffles</h4>
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {raffleItems.map((item, idx) => (
        <div
          key={idx}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '0.6rem 0.75rem',
            background: T.inkWash,
            borderRadius: radius.base,
          }}
        >
          <div>
            <span style={{ fontSize: typography.sm, fontWeight: '700', color: T.ink }}>
              {item.name}
            </span>
            <span style={{ fontSize: typography.xs, color: T.faint, marginLeft: '0.5rem' }}>
              (${item.value})
            </span>
          </div>
          <button
            onClick={() => drawRaffleWinner(item)}
            style={{
              // `goldInk`, not white: the evening gold is a LIGHT gold, so a
              // white label on it reads about 1.5:1. Text tokens track the
              // ground; this one tracks the accent.
              background: T.gold,
              color: T.goldInk,
              border: 'none',
              borderRadius: radius.sm,
              padding: '5px 12px',
              fontSize: typography.xs,
              fontWeight: '800',
              cursor: 'pointer',
            }}
          >
            Draw Winner
          </button>
        </div>
      ))}
    </div>
  </div>
);

export const PublicEventLink = ({ selectedEventId }: PublicEventLinkProps) => {
  const toast = useToast();
  return (
    <div style={panelStyle}>
      <h4 style={headingStyle}>Public Event Link</h4>
      <div
        style={{
          background: T.bgSurface,
          padding: '0.75rem 1rem',
          borderRadius: radius.base,
          border: `1px solid ${T.borderSubtle}`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '0.75rem',
        }}
      >
        <code
          style={{
            fontSize: typography.sm,
            color: T.gold,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            fontFamily: '"SF Mono", "Fira Code", monospace',
            fontWeight: '500',
          }}
        >
          /event/{selectedEventId.substring(0, 8)}
        </code>
        <button
          onClick={() => {
            navigator.clipboard.writeText(`${window.location.origin}/event/${selectedEventId}`);
            toast.success('Link copied!');
          }}
          aria-label="Copy public event link"
          style={{
            background: 'none',
            border: 'none',
            color: T.gold,
            cursor: 'pointer',
            padding: '4px',
            borderRadius: radius.sm,
            display: 'flex',
          }}
        >
          <FaPaperPlane size={13} />
        </button>
      </div>
      <button
        onClick={() => window.open(`/event/${selectedEventId}`, '_blank')}
        style={{
          width: '100%',
          padding: '0.7rem',
          // The primary action on this panel, as an INVERTED solid. `#1a1a1a` on
          // `#fff` was a light-arm pair: on the evening ground it became a
          // near-black button on a near-black card, the control disappearing
          // entirely. The accent is not the fix either, because
          // `--ml-accent-events` is tuned as INK and its dark arm is a light
          // vermilion, so a white label on it lands near 2:1. `inkFill` flips
          // with the scene and carries its own label colour: 16.5:1 in both.
          background: T.inkFill,
          color: T.onInkFill,
          border: 'none',
          borderRadius: radius.base,
          fontSize: typography.sm,
          fontWeight: '700',
          cursor: 'pointer',
          fontFamily: '"Manrope", sans-serif',
        }}
      >
        View Event Page
      </button>
    </div>
  );
};

export const EventAssets = ({
  event,
  selectedEventId,
  handleEventPhotoUpload,
}: EventAssetsProps) => (
  <div style={panelStyle}>
    <h4 style={headingStyle}>Assets</h4>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
      <label
        style={{
          height: '64px',
          borderRadius: radius.base,
          border: `1.5px dashed ${T.borderStrong}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          transition: 'border-color 0.2s',
          color: T.faint,
        }}
      >
        {/* `color` is inherited from the label so the glyph follows the scene;
            the old `color="#ccc"` was invisible on the evening ground. */}
        <FaPlus size={14} />
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(e) => handleEventPhotoUpload(e.target.files?.[0], selectedEventId)}
        />
      </label>
      {(event?.gallery_images || []).slice(0, 5).map((img, idx) => (
        <div
          key={idx}
          style={{
            height: '64px',
            borderRadius: radius.base,
            overflow: 'hidden',
            border: `1px solid ${T.borderSubtle}`,
          }}
        >
          <img src={img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
      ))}
    </div>
  </div>
);
