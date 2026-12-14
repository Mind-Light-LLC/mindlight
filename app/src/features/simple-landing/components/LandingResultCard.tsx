import React, { useState } from 'react';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import { formatEin, formatNonUsCountry } from '@lib/nonprofitFormatters';

const GOLD = '#D4AF37';
const INK = '#181818';
const INK_MUTED = '#6b6560';
const HAIRLINE = '#e9e5dc';

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function OrgLogo({ url, name }: { url: string | null; name: string }): JSX.Element {
  const [failed, setFailed] = useState(false);
  const showImg = url && !failed;
  return (
    <div
      style={{
        width: 44,
        height: 44,
        borderRadius: '10px',
        flexShrink: 0,
        overflow: 'hidden',
        background: '#eceae4',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '13px',
        fontWeight: 700,
        color: '#57534e',
      }}
    >
      {showImg ? (
        <img
          src={url}
          alt=""
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          onError={() => setFailed(true)}
        />
      ) : (
        initialsFromName(name)
      )}
    </div>
  );
}

/**
 * Full address when the source has it (street, city, state zip, country for non-US),
 * so a searcher can tell lookalike organizations apart at a glance.
 */
function locationLabel(row: FederatedNonprofit): string {
  const cityStateZip = [[row.city, row.state].filter(Boolean).join(', '), row.zip]
    .filter(Boolean)
    .join(' ');
  const base = [row.address, cityStateZip].filter(Boolean).join(', ');
  const nonUsCountry = formatNonUsCountry(row.country);
  if (!nonUsCountry) return base;
  if (!base) return nonUsCountry;
  if (base.toLowerCase().includes(nonUsCountry.toLowerCase())) return base;
  return `${base}, ${nonUsCountry}`;
}

function isUsEinIdentifier(row: FederatedNonprofit, identifier: string): boolean {
  if (row.source === 'propublica' || row.source === 'irs') return true;
  if (row.source === 'manual') return false;
  return (row.country ?? '').trim().toUpperCase() === 'US' && /^\d{2}-?\d{7}$/.test(identifier);
}

export interface LandingResultCardProps {
  row: FederatedNonprofit;
  /** Org already has a claimed workspace -> the CTA is a join request. */
  hasWorkspace: boolean;
  onPick: (row: FederatedNonprofit) => void;
  /** Hover or keyboard focus on this row (the hero Phil card reads it). */
  onHighlight?: (row: FederatedNonprofit) => void;
}

export function LandingResultCard({
  row,
  hasWorkspace,
  onPick,
  onHighlight,
}: LandingResultCardProps): JSX.Element {
  const place = locationLabel(row);
  const identifier = row.ein?.trim() ?? '';
  const usRegistry = isUsEinIdentifier(row, identifier);
  return (
    <li style={{ listStyle: 'none' }}>
      <button
        type="button"
        onClick={() => onPick(row)}
        data-testid="landing-result-card"
        style={{
          width: '100%',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.85rem',
          padding: '0.85rem 1rem',
          background: '#ffffff',
          border: `1px solid ${HAIRLINE}`,
          borderRadius: '14px',
          cursor: 'pointer',
          textAlign: 'left',
          transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
        }}
        onFocus={() => onHighlight?.(row)}
        onMouseEnter={(e) => {
          onHighlight?.(row);
          e.currentTarget.style.borderColor = GOLD;
          e.currentTarget.style.boxShadow = '0 4px 16px rgba(212, 175, 55, 0.14)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = HAIRLINE;
          e.currentTarget.style.boxShadow = 'none';
        }}
      >
        <OrgLogo url={row.logo_url} name={row.name} />
        <span
          style={{
            flex: '1 1 12rem',
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            overflowWrap: 'anywhere',
          }}
        >
          <span
            style={{
              fontSize: '15px',
              fontWeight: 600,
              color: INK,
              whiteSpace: 'normal',
            }}
          >
            {row.name}
          </span>
          <span style={{ fontSize: '12.5px', color: INK_MUTED }}>
            {place || row.category || ''}
          </span>
          {identifier ? (
            <span style={{ fontSize: '12.5px', color: INK_MUTED }}>
              <strong style={{ fontWeight: 700 }}>{usRegistry ? 'EIN' : 'Registration No.'}</strong>{' '}
              {usRegistry ? formatEin(identifier) : identifier}
            </span>
          ) : null}
        </span>
        <span
          className="ml-glass-cta ml-glass-cta--nav-compact ml-glass-cta--aurora-gold"
          style={{ marginLeft: 'auto' }}
        >
          {hasWorkspace ? 'Join workspace' : 'Create workspace'}
        </span>
      </button>
    </li>
  );
}
