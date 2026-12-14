import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, Sparkles, Loader2 } from 'lucide-react';
import { intelligenceApi } from '@api';
import { DONORS_ACCENT, DONORS_ACCENT_SOFT_BG, DONORS_ACCENT_SOFT_BORDER } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS } from '../donorWorkspaceTokens';
import { buildStorySoFar } from './helpers';
import { tideRise } from '../motion';

interface ProfileSummaryProps {
  donor: any;
  /** Active nonprofit id; required to request Phil's deeper brief. */
  nonprofitId?: string;
}

type BriefState = 'idle' | 'loading' | 'done' | 'unavailable';

/** Phil resolves the donor by unique email when present, else by name. */
function buildBriefPrompt(donor: any): string {
  const name = (donor?.name || '').trim();
  const email = (donor?.email || '').trim();
  const subject = email ? `${name || 'this donor'} (${email})` : name;
  return `Give me a donor brief on ${subject}.`;
}

/**
 * "Story so far" card. The plain-English local summary renders instantly; a
 * deliberate button asks Phil for a deeper, citation-grounded brief (the
 * donor_brief skill). Local text always stays visible, so an abstain or a
 * transport error is a soft no-op, never a broken card.
 */
const ProfileSummary = ({ donor, nonprofitId }: ProfileSummaryProps) => {
  const sentences = buildStorySoFar(donor);
  const [state, setState] = useState<BriefState>('idle');
  const [brief, setBrief] = useState('');
  const [sourceCount, setSourceCount] = useState(0);

  const canDeepen = Boolean(nonprofitId) && Boolean(donor?.email || donor?.name);

  const deepen = async () => {
    if (!nonprofitId) return;
    setState('loading');
    try {
      const { envelope } = await intelligenceApi.philV3TextTurn({
        nonprofitId,
        prompt: buildBriefPrompt(donor),
      });
      const text = envelope?.status === 'completed' ? envelope.message.text.trim() : '';
      if (text) {
        setBrief(text);
        setSourceCount(envelope?.message.evidence?.citations?.length ?? 0);
        setState('done');
      } else {
        // Abstained / clarify / blocked / empty — keep the local story, note softly.
        setState('unavailable');
      }
    } catch {
      setState('unavailable');
    }
  };

  return (
    <div
      style={{
        background: DONORS_ACCENT_SOFT_BG,
        border: `1px solid ${DONORS_ACCENT_SOFT_BORDER}`,
        borderRadius: '16px',
        padding: '1.25rem 1.4rem',
      }}
    >
      <div
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}
      >
        <BookOpen size={16} color={DONORS_ACCENT} />
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 800,
            color: DONORS_ACCENT,
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
          }}
        >
          Story so far
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {sentences.map((s, i) => (
          <p
            key={i}
            style={{
              margin: 0,
              fontSize: '0.9rem',
              fontWeight: 600,
              color: DONOR_WORKSPACE_TOKENS.ink,
              lineHeight: 1.55,
            }}
          >
            {s}
          </p>
        ))}
      </div>

      {/* ── Phil's deeper brief ─────────────────────────────────── */}
      {state === 'done' && (
        <motion.div
          variants={tideRise}
          initial="hidden"
          animate="show"
          style={{
            marginTop: '1rem',
            paddingTop: '1rem',
            borderTop: `1px solid ${DONORS_ACCENT_SOFT_BORDER}`,
          }}
        >
          <div
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}
          >
            <Sparkles size={13} color={DONORS_ACCENT} />
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                color: DONORS_ACCENT,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}
            >
              Phil&apos;s brief
            </span>
          </div>
          <p
            style={{
              margin: 0,
              fontSize: '0.9rem',
              fontWeight: 500,
              color: DONOR_WORKSPACE_TOKENS.ink,
              lineHeight: 1.6,
              whiteSpace: 'pre-wrap',
            }}
          >
            {brief}
          </p>
          {sourceCount > 0 && (
            <div
              style={{
                marginTop: '0.6rem',
                fontSize: '0.7rem',
                fontWeight: 600,
                color: 'var(--ml-color-text-muted, #999)',
              }}
            >
              Grounded in {sourceCount} gift {sourceCount === 1 ? 'record' : 'records'}
            </div>
          )}
        </motion.div>
      )}

      {/* ── Trigger / status footer ─────────────────────────────── */}
      {state !== 'done' && (
        <div style={{ marginTop: '0.9rem' }}>
          {canDeepen && (state === 'idle' || state === 'unavailable') && (
            <button
              onClick={deepen}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.5rem 0.9rem',
                background: 'var(--ml-color-surface-card, #fff)',
                border: `1px solid ${DONORS_ACCENT_SOFT_BORDER}`,
                borderRadius: '10px',
                color: DONORS_ACCENT,
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Sparkles size={13} />
              {state === 'unavailable' ? 'Try again' : 'Deepen this brief with Phil'}
            </button>
          )}

          {state === 'loading' && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: 'var(--ml-color-text-muted, #999)',
              }}
            >
              <Loader2 size={13} className="spin" /> Phil is reading the giving history…
            </div>
          )}

          {state === 'unavailable' && (
            <span
              style={{
                marginLeft: '0.6rem',
                fontSize: '0.72rem',
                fontWeight: 600,
                color: DONOR_WORKSPACE_TOKENS.faint,
              }}
            >
              No deeper brief available right now.
            </span>
          )}

          {!canDeepen && state === 'idle' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.72rem',
                fontWeight: 600,
                color: 'var(--ml-color-text-muted, #999)',
              }}
            >
              <Sparkles size={12} color={DONOR_WORKSPACE_TOKENS.faint} />
              Phil can deepen this brief
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ProfileSummary;
