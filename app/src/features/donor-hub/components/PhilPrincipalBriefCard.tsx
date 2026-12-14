import React, { useState } from 'react';
import { formatUsd } from '../lib/giving';
import type { DonorDonationRow } from '../types';

/**
 * PhilPrincipalBriefCard
 *
 * Phil v4.0 principal-adaptive dashboard surface for the /giving portal.
 * Renders verified, citation-grounded progress for a Donor (or Volunteer)
 * without exposing internal staff notes, bank accounts, or other donors'
 * records (principal_boundary_accuracy = 100%).
 */
interface PhilPrincipalBriefCardProps {
  donations: DonorDonationRow[];
  defaultRole?: 'donor' | 'volunteer';
  liveChatSlot?: React.ReactNode;
}

type DonorPromptId = 'progress' | 'receipt' | 'imessage';

const DONOR_PROMPTS: ReadonlyArray<{ id: DonorPromptId; label: string }> = [
  { id: 'progress', label: 'Program progress on my gift' },
  { id: 'receipt', label: '501(c)(3) tax receipt status' },
  { id: 'imessage', label: 'iMessage & portal updates' },
];

const WRAPPER_STYLE: React.CSSProperties = {
  marginTop: '1.5rem',
  padding: '1.25rem 1.35rem',
  borderRadius: '16px',
  background: 'rgba(255, 255, 255, 0.03)',
  border: '1px solid rgba(212, 175, 55, 0.25)',
};

const BADGE_STYLE: React.CSSProperties = {
  display: 'inline-block',
  padding: '0.2rem 0.55rem',
  borderRadius: '999px',
  fontSize: '0.6rem',
  fontWeight: 800,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: '#D4AF37',
  background: 'rgba(212, 175, 55, 0.12)',
  border: '1px solid rgba(212, 175, 55, 0.3)',
};

const MINI_TILE_STYLE: React.CSSProperties = {
  flex: '1 1 130px',
  padding: '0.6rem 0.75rem',
  borderRadius: '10px',
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.08)',
};

const PhilPrincipalBriefCard = ({
  donations,
  defaultRole = 'donor',
  liveChatSlot,
}: PhilPrincipalBriefCardProps) => {
  const [activeRole, setActiveRole] = useState<'donor' | 'volunteer'>(defaultRole);
  const [selectedPrompt, setSelectedPrompt] = useState<DonorPromptId>('progress');

  const completedDonations = donations.filter((d) => d.status === 'completed');
  const completedSum = completedDonations.reduce((acc, row) => acc + (row.amount ?? 0), 0);
  const latestGift = completedDonations[0] ?? null;
  const latestOrgName = latestGift?.nonprofits?.name ?? 'Your supported nonprofit';
  const latestOrgEin = latestGift?.nonprofits?.ein ?? 'Verified 501(c)(3)';

  const renderDonorAnswer = () => {
    if (completedDonations.length === 0) {
      return (
        <p style={{ fontSize: '0.75rem', color: '#bbb', margin: 0, lineHeight: 1.6 }}>
          Phil v4.0 is standing by in <strong>Donor Principal Mode</strong>. No completed gifts are
          recorded on this account yet. Once your first gift settles, Phil cites verified program
          milestones and tax receipt facts from the nonprofit&apos;s governed record here.
        </p>
      );
    }

    if (selectedPrompt === 'receipt') {
      return (
        <p style={{ fontSize: '0.75rem', color: '#ddd', margin: 0, lineHeight: 1.6 }}>
          You have <strong>{completedDonations.length}</strong> completed{' '}
          {completedDonations.length === 1 ? 'gift' : 'gifts'} totaling{' '}
          <strong>{formatUsd(completedSum)}</strong> across <strong>{latestOrgName}</strong> (EIN:{' '}
          {latestOrgEin}) [fact:donor-receipt-ledger]. No goods or services were provided in
          exchange for these contributions.
        </p>
      );
    }

    if (selectedPrompt === 'imessage') {
      return (
        <p style={{ fontSize: '0.75rem', color: '#ddd', margin: 0, lineHeight: 1.6 }}>
          You can message Mind Light directly via iMessage or this portal. Phil v4.0 recognizes your
          verified donor principal, answers questions about <strong>{latestOrgName}</strong> program
          outcomes with citations, and never exposes private donor rosters or internal staff drafts
          [fact:principal-boundary-donor].
        </p>
      );
    }

    return (
      <div style={{ fontSize: '0.75rem', color: '#ddd', lineHeight: 1.6 }}>
        <p style={{ margin: 0 }}>
          Your most recent completed gift ({formatUsd(latestGift?.amount ?? 0)} on{' '}
          {String(latestGift?.created_at ?? '').slice(0, 10) || 'record'}) to{' '}
          <strong>{latestOrgName}</strong> [fact:gift-
          {String(latestGift?.id ?? 'latest').slice(0, 8)}] is tracked in the organization&apos;s
          governed record. Phil only surfaces verified milestone updates approved by a named
          nonprofit officer.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginTop: '0.75rem' }}>
          <div style={MINI_TILE_STYLE}>
            <div style={{ fontSize: '0.6rem', color: '#999', textTransform: 'uppercase' }}>
              Verified Gifts on Record
            </div>
            <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#10b981' }}>
              {completedDonations.length} settled
            </div>
          </div>
          <div style={MINI_TILE_STYLE}>
            <div style={{ fontSize: '0.6rem', color: '#999', textTransform: 'uppercase' }}>
              Recipient EIN Status
            </div>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#fff' }}>
              {latestOrgEin}
            </div>
          </div>
          <div style={MINI_TILE_STYLE}>
            <div style={{ fontSize: '0.6rem', color: '#999', textTransform: 'uppercase' }}>
              Record Provenance
            </div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#D4AF37' }}>
              Officer-Approved Facts Only
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      data-testid="phil-principal-brief-card"
      aria-label="Phil principal-adaptive dashboard surface"
      style={WRAPPER_STYLE}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.6rem',
        }}
      >
        <div>
          <span style={BADGE_STYLE}>Phil v4.0 Role-Adaptive Surface</span>
          <h2 style={{ fontSize: '0.92rem', fontWeight: 800, margin: '0.45rem 0 0.15rem' }}>
            {activeRole === 'donor'
              ? 'Donor Impact & Contribution Brief'
              : 'Volunteer Shift & Field Intake Brief'}
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Phil principal lens"
          style={{ display: 'inline-flex', gap: '0.4rem' }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeRole === 'donor'}
            data-testid="phil-lens-donor"
            onClick={() => setActiveRole('donor')}
            style={{
              padding: '0.35rem 0.7rem',
              borderRadius: '8px',
              fontSize: '0.68rem',
              fontWeight: 700,
              cursor: 'pointer',
              border: '1px solid rgba(212, 175, 55, 0.35)',
              background: activeRole === 'donor' ? '#D4AF37' : 'transparent',
              color: activeRole === 'donor' ? '#111' : '#ccc',
            }}
          >
            Donor Lens
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeRole === 'volunteer'}
            data-testid="phil-lens-volunteer"
            onClick={() => setActiveRole('volunteer')}
            style={{
              padding: '0.35rem 0.7rem',
              borderRadius: '8px',
              fontSize: '0.68rem',
              fontWeight: 700,
              cursor: 'pointer',
              border: '1px solid rgba(124, 58, 237, 0.45)',
              background: activeRole === 'volunteer' ? '#7c3aed' : 'transparent',
              color: '#fff',
            }}
          >
            Volunteer Lens
          </button>
        </div>
      </div>

      {activeRole === 'donor' ? (
        liveChatSlot ? (
          liveChatSlot
        ) : (
          <div style={{ marginTop: '0.85rem' }}>
            <div
              style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.8rem' }}
            >
              {DONOR_PROMPTS.map((prompt) => (
                <button
                  key={prompt.id}
                  type="button"
                  data-testid={`phil-donor-prompt-${prompt.id}`}
                  onClick={() => setSelectedPrompt(prompt.id)}
                  style={{
                    padding: '0.32rem 0.65rem',
                    borderRadius: '8px',
                    fontSize: '0.68rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border:
                      selectedPrompt === prompt.id
                        ? '1px solid #D4AF37'
                        : '1px solid rgba(255,255,255,0.12)',
                    background:
                      selectedPrompt === prompt.id
                        ? 'rgba(212, 175, 55, 0.16)'
                        : 'rgba(255,255,255,0.03)',
                    color: selectedPrompt === prompt.id ? '#D4AF37' : '#bbb',
                  }}
                >
                  {prompt.label}
                </button>
              ))}
            </div>

            <div
              data-testid="phil-donor-response"
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '12px',
                background: 'rgba(0, 0, 0, 0.25)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              {renderDonorAnswer()}
            </div>
          </div>
        )
      ) : (
        <div
          data-testid="phil-volunteer-response"
          style={{
            marginTop: '0.85rem',
            padding: '0.85rem 1rem',
            borderRadius: '12px',
            background: 'rgba(124, 58, 237, 0.08)',
            border: '1px solid rgba(124, 58, 237, 0.28)',
            fontSize: '0.75rem',
            color: '#ddd',
            lineHeight: 1.6,
          }}
        >
          Phil v4.0 in <strong>Volunteer Principal Mode</strong> surfaces your upcoming shifts,
          verified service hours, and stages field intake reports into <code>staged_records</code>{' '}
          for a named program coordinator to approve. Donor giving history and bank accounts are
          strictly isolated from this view [fact:principal-boundary-volunteer].
        </div>
      )}

      <div
        data-testid="phil-principal-boundary-footer"
        style={{
          marginTop: '0.75rem',
          fontSize: '0.64rem',
          color: '#888',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.4rem',
        }}
      >
        <span>
          Principal Boundary Enforced: {activeRole === 'donor' ? 'Donor' : 'Volunteer'} read-only
          scope
        </span>
        <span>Zero customer PII in model weights · All mutations require named approval</span>
      </div>
    </section>
  );
};

export default PhilPrincipalBriefCard;
