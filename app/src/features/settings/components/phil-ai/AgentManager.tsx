import React from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { PHIL_JOB_PACK_OVERVIEW, getSettings } from '@features/phil';
import { SETTINGS_THEME as T } from '../../shell';

const PolicyPill = ({ children }: { children: React.ReactNode }) => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '0.35rem 0.6rem',
      borderRadius: '999px',
      background: T.goldSoft,
      color: T.gold,
      fontSize: '0.7rem',
      fontWeight: 800,
    }}
  >
    {children}
  </span>
);

const PolicyCard = ({ title, body, value }: { title: string; body: string; value: string }) => (
  <div
    style={{
      borderRadius: '14px',
      border: `1px solid ${T.borderSubtle}`,
      background: T.surface,
      padding: '1rem',
      display: 'grid',
      gap: '0.45rem',
    }}
  >
    <div
      style={{ fontSize: '0.7rem', fontWeight: 800, color: T.muted, textTransform: 'uppercase' }}
    >
      {title}
    </div>
    <div style={{ fontSize: '1rem', fontWeight: 800, color: T.ink }}>{value}</div>
    <div style={{ fontSize: '0.8rem', lineHeight: 1.55, color: T.muted }}>{body}</div>
  </div>
);

/**
 * Policy Engine tab. Painted from the settings tokens rather than the
 * `rgba(255,255,255,0.94)` cards and `#111827` / `#5B6472` text it carried,
 * which were near-white panes with near-black type and did not survive the
 * evening scene. The section title lives in the `SettingsSection` header the
 * panel mounts this inside, so the in-body `<h3>` that repeated it is gone.
 */
export const AgentManager = () => {
  const settings = getSettings();

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem', fontFamily: T.font }}
    >
      <p
        style={{
          fontSize: '0.84rem',
          color: T.muted,
          margin: 0,
          lineHeight: 1.6,
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.6rem',
        }}
      >
        <ShieldCheck size={18} style={{ color: T.gold, flexShrink: 0, marginTop: 2 }} aria-hidden />
        <span>
          Phil is not a bag of specialized agents. This page shows the bounded job packs, research
          posture, approval stance, and evidence rules that control how the operating canvas
          behaves.
        </span>
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem',
        }}
      >
        <PolicyCard
          title="Research Policy"
          value={String(settings.researchMode || 'official_first').replace(/_/g, ' ')}
          body="Official sources outrank everything else. External research is only used when verified workspace data is missing, stale, or not enough."
        />
        <PolicyCard
          title="Approval Posture"
          value="Draft + approve"
          body="Campaigns, grant drafts, and communication artifacts stay in draft mode. Phil prepares the packet, but approvers still decide whether it ships."
        />
        <PolicyCard
          title="Evidence Strictness"
          value={String(settings.citationStrictness || 'compact').replace(/_/g, ' ')}
          body="Responses expose compact evidence: claims, citations, freshness, confidence, and the exact research path that was used."
        />
      </div>

      <div style={{ display: 'grid', gap: '1rem' }}>
        {PHIL_JOB_PACK_OVERVIEW.map((pack) => (
          <div
            key={pack.id}
            style={{
              borderRadius: '16px',
              border: `1px solid ${T.borderSubtle}`,
              background: T.surface,
              padding: '1.25rem',
              display: 'grid',
              gap: '0.85rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: '1rem',
                alignItems: 'flex-start',
              }}
            >
              <div style={{ display: 'grid', gap: '0.35rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Sparkles size={15} style={{ color: T.gold }} aria-hidden />
                  <span style={{ fontSize: '1rem', fontWeight: 800, color: T.ink }}>
                    {pack.label}
                  </span>
                </div>
                <div style={{ fontSize: '0.82rem', lineHeight: 1.55, color: T.muted }}>
                  {pack.summary}
                </div>
              </div>
              <PolicyPill>{pack.jobs.length} jobs</PolicyPill>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {pack.jobs.map((job) => (
                <PolicyPill key={job}>{job}</PolicyPill>
              ))}
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
};
