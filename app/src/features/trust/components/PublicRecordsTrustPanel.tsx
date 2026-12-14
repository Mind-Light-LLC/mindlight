import React from 'react';
import { Link } from 'react-router';
import { FaExternalLinkAlt } from 'react-icons/fa';
import irsStyles from './IRSStatus.module.css';
import {
  IRS_LINKS,
  TRUST_DISCLAIMER_LEGAL,
  TRUST_SECURITY_BLURB,
  tierHeadline,
  tierSubtitle,
} from '../copy/trustCopy';
import { formatEinDisplay } from '../utils/normalizeEin';
import type { NonprofitTrustSignalsEmbed } from '@api/domains/publicMap';

export type PublicRecordsTrustPanelProps = {
  themeColor: string;
  /** 9-digit EIN; used for verify deep-link */
  einDigits: string | null | undefined;
  trust: Pick<NonprofitTrustSignalsEmbed, 'trust_tier' | 'computed_at' | 'ein_norm'> | null;
};

function Field({
  label,
  value,
  themeColor,
}: {
  label: string;
  value: React.ReactNode;
  themeColor: string;
}) {
  return (
    <div className={irsStyles.field}>
      <div className={irsStyles.fieldLabel}>{label}</div>
      <div className={irsStyles.fieldValue} style={{ color: '#F5EFE0' }}>
        {value || <span style={{ color: themeColor, fontStyle: 'italic' }}>—</span>}
      </div>
    </div>
  );
}

export function PublicRecordsTrustPanel({
  themeColor,
  einDigits,
  trust,
}: PublicRecordsTrustPanelProps) {
  const hasTrustRow = trust != null;
  const tier = trust?.trust_tier;
  const verifyPath = einDigits && einDigits.length === 9 ? `/verify/${einDigits}` : null;

  return (
    <section
      className={irsStyles.section}
      style={{
        background: `${themeColor}05`,
        borderColor: `${themeColor}20`,
      }}
    >
      <div className={irsStyles.headerRow}>
        <div className={irsStyles.sectionHeader} style={{ color: themeColor }}>
          [PUBLIC RECORDS &amp; ELIGIBILITY]
        </div>
        <div
          className={irsStyles.statusBadge}
          style={{
            color: themeColor,
            borderColor: `${themeColor}50`,
            background: `${themeColor}10`,
          }}
        >
          <span>
            {hasTrustRow && typeof tier === 'number' ? tierHeadline(tier) : 'Snapshot pending'}
          </span>
        </div>
      </div>

      <p style={{ margin: 0, fontSize: '0.8rem', lineHeight: 1.6, color: '#a8a29e' }}>
        {hasTrustRow && typeof tier === 'number'
          ? tierSubtitle(tier)
          : 'When our latest IRS public-data run includes this EIN, a registry summary and signed attestations appear here and on the verification page.'}
      </p>

      <div className={irsStyles.grid}>
        <Field
          label="EIN"
          themeColor={themeColor}
          value={einDigits && einDigits.length === 9 ? formatEinDisplay(einDigits) : null}
        />
        <Field
          label="Mind Light registry tier"
          themeColor={themeColor}
          value={hasTrustRow && typeof tier === 'number' ? String(tier) : null}
        />
        <Field
          label="Summary last computed"
          themeColor={themeColor}
          value={trust?.computed_at ? new Date(trust.computed_at).toLocaleString() : null}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        <div
          style={{ fontSize: '0.65rem', letterSpacing: '1.5px', color: '#888', fontWeight: 700 }}
        >
          OFFICIAL IRS SOURCES
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <SourceLink href={IRS_LINKS.bmf} label="BMF extract" themeColor={themeColor} />
          <SourceLink href={IRS_LINKS.pub78} label="Publication 78" themeColor={themeColor} />
          <SourceLink
            href={IRS_LINKS.autoRev}
            label="Auto-revocation list"
            themeColor={themeColor}
          />
        </div>
      </div>

      {verifyPath ? (
        <Link
          to={verifyPath}
          className="glass-button bubbliefied gold"
          style={{
            width: '100%',
            justifyContent: 'center',
            textTransform: 'none',
            fontSize: '0.8rem',
            padding: '1rem 1.5rem',
            letterSpacing: '0.5px',
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            boxSizing: 'border-box',
          }}
        >
          View verification details &amp; attestations →
        </Link>
      ) : null}

      <div
        className={irsStyles.footnote}
        style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
      >
        <span>{TRUST_DISCLAIMER_LEGAL}</span>
        <span style={{ color: '#777' }}>{TRUST_SECURITY_BLURB}</span>
      </div>
    </section>
  );
}

function SourceLink({
  href,
  label,
  themeColor,
}: {
  href: string;
  label: string;
  themeColor: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        fontSize: '0.72rem',
        color: themeColor,
        textDecoration: 'none',
        border: `1px solid ${themeColor}40`,
        borderRadius: 999,
        padding: '0.35rem 0.75rem',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
      }}
    >
      {label}
      <FaExternalLinkAlt size={9} style={{ opacity: 0.7 }} />
    </a>
  );
}
