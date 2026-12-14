/**
 * The encyclopedia-style infobox: logo, tagline, and the at-a-glance identity rows.
 * Presentation only. Every value arrives pre-formatted from `buildOrgProfile`, so
 * this component owns layout and nothing else.
 *
 * It deliberately does NOT repeat the org name. A print encyclopedia captions its
 * infobox because the box floats far from the title; here the box sits inches from
 * the article header, so repeating the name would duplicate the content and give
 * screen readers the same heading twice. The article header owns the name; the box
 * is labelled "Organization at a glance" instead.
 *
 * Renders as an <aside> next to the article on wide viewports and stacks above it on
 * narrow ones (the parent owns the grid). Returns null when there is nothing to show,
 * so an org record we could not load degrades to just the article, not a hollow box.
 */
import React from 'react';
import { BadgeCheck } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import { OrgLogo } from '@components/ui';
import { HUB_TOKENS, hubKickerStyle, hubPanelStyle } from '../knowledgeHubTokens';
import type { OrgProfile } from './orgProfile';

export interface OrgInfoboxProps {
  profile: OrgProfile;
}

export function OrgInfobox({ profile }: OrgInfoboxProps) {
  if (profile.infobox.length === 0 && !profile.logoUrl && !profile.tagline) return null;

  return (
    <aside
      aria-label="Organization at a glance"
      style={{
        ...hubPanelStyle,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
        padding: '1rem',
      }}
    >
      <p style={hubKickerStyle}>At a glance</p>

      {/* Decorative: the org name is stated directly beneath it in text, so a
          logo that fails to load collapses the slot rather than showing a
          letter under the heading. */}
      <OrgLogo
        src={profile.logoUrl}
        alt=""
        fallback={null}
        style={{
          width: '100%',
          maxHeight: '104px',
          objectFit: 'contain',
          borderRadius: radius.lg,
          // A stable light plate so dark-ink logos stay legible in night mode.
          background: 'rgba(255, 255, 255, 0.92)',
          padding: '0.5rem',
        }}
      />

      {profile.verified ? (
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.3rem',
            alignSelf: 'flex-start',
            color: HUB_TOKENS.gold,
            fontSize: typography.xs,
            fontWeight: typography.bold,
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
          }}
        >
          <BadgeCheck size={14} aria-hidden="true" />
          <span>Verified</span>
        </div>
      ) : null}

      {profile.tagline ? (
        <p
          style={{
            margin: 0,
            fontSize: typography.sm,
            color: HUB_TOKENS.muted,
            lineHeight: typography.loose,
          }}
        >
          {profile.tagline}
        </p>
      ) : null}

      {profile.infobox.length > 0 ? (
        <dl style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {profile.infobox.map((item) => (
            <div
              key={item.label}
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 5.5rem) minmax(0, 1fr)',
                gap: '0.5rem',
                alignItems: 'baseline',
                borderTop: `1px solid ${HUB_TOKENS.borderSubtle}`,
                paddingTop: '0.5rem',
              }}
            >
              <dt
                style={{
                  fontSize: typography.xs,
                  fontWeight: typography.bold,
                  color: HUB_TOKENS.muted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                {item.label}
              </dt>
              <dd
                style={{
                  margin: 0,
                  fontSize: typography.sm,
                  color: HUB_TOKENS.ink,
                  overflowWrap: 'anywhere',
                }}
              >
                {item.href ? (
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noreferrer noopener"
                    style={{ color: HUB_TOKENS.gold, textDecoration: 'none' }}
                  >
                    {item.value}
                  </a>
                ) : (
                  item.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </aside>
  );
}
