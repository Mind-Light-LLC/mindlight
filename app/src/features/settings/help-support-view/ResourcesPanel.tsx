import React from 'react';
import { ExternalLink, FileText, ShieldCheck, Activity } from 'lucide-react';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { RESOURCE_LINKS } from './constants';

void RESOURCE_LINKS;

const LIVE_LINKS = [
  {
    icon: Activity,
    title: 'Live System Status',
    description: 'Real-time checks across the workspace, database, and Phil',
    href: '/status',
  },
  {
    icon: FileText,
    title: 'Privacy Policy',
    description: 'How organization, donor, and team records are protected',
    href: '/privacy-policy',
  },
  {
    icon: ShieldCheck,
    title: 'Data Retention & Erasure',
    description: 'Retention rules, portable exports, and account erasure',
    href: '/privacy',
  },
] as const;

const ResourcesPanel = () => (
  <div>
    <h3
      style={{
        fontSize: '0.75rem',
        fontWeight: '700',
        color: T.muted,
        textTransform: 'uppercase',
        letterSpacing: '1px',
        marginBottom: '1rem',
        marginTop: 0,
      }}
    >
      Policies &amp; Status
    </h3>
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {LIVE_LINKS.map((item) => (
        <a
          key={item.href}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            background: T.card,
            border: `1px solid ${T.borderSubtle}`,
            borderRadius: '14px',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.85rem',
            textDecoration: 'none',
          }}
        >
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: T.goldSoft,
              color: T.gold,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <item.icon size={18} aria-hidden />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: '700', fontSize: '0.85rem', color: T.ink }}>{item.title}</div>
            <div style={{ fontSize: '0.72rem', color: T.muted, marginTop: '0.15rem' }}>
              {item.description}
            </div>
          </div>
          <ExternalLink size={14} color={T.muted} aria-hidden />
        </a>
      ))}
    </div>
  </div>
);

export default ResourcesPanel;
