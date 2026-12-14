import React from 'react';
import type { IntegrationKey } from './integrationsDataA';

const LOGO_URL_BY_KEY: Partial<Record<IntegrationKey, string>> = {
  salesforce: '/logos/integrations/salesforce.svg',
  hubspot: '/logos/integrations/hubspot.svg',
  blackbaud: '/images/crm-logos/blackbaud.png',
  quickbooks: '/logos/integrations/quickbooks.svg',
  stripe: '/logos/integrations/stripe.svg',
  givebutter: '/logos/integrations/givebutter-crm.svg',
  submittable: '/logos/integrations/submittable.svg',
  monday: '/logos/integrations/monday.svg',
  googledrive: '/logos/integrations/googledrive.svg',
};

export function getAppTileBackground(key: IntegrationKey): string {
  switch (key) {
    case 'keela':
      return 'linear-gradient(145deg, #7c4dff, #5b21b6)';
    case 'everyorg':
      return 'linear-gradient(145deg, #00b88c, #008566)';
    case 'apricot':
      return 'linear-gradient(145deg, #fb923c, #ea580c)';
    case 'csv':
      return 'linear-gradient(145deg, #22c55e, #15803d)';
    case 'context':
      return 'linear-gradient(145deg, #9333ea, #6b21a8)';
    case 'memory':
      return 'linear-gradient(145deg, #d4af37, #a17c12)';
    case 'staff':
      return 'linear-gradient(145deg, #6366f1, #4338ca)';
    case 'givebutter':
      return '#fffdf5';
    default:
      return '#ffffff';
  }
}

export function IntegrationAppIcon({ keyName }: { keyName: IntegrationKey }): JSX.Element {
  const logoSrc = LOGO_URL_BY_KEY[keyName];
  if (logoSrc) {
    return (
      <img
        src={logoSrc}
        alt=""
        style={{ width: 26, height: 26, objectFit: 'contain', pointerEvents: 'none' }}
      />
    );
  }

  const svgProps = {
    width: 22,
    height: 22,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: '#f8f7f4',
    strokeWidth: 2.2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  switch (keyName) {
    case 'keela':
      return (
        <svg {...svgProps}>
          <path d="M7 5v14M17 5l-7.5 7L17 19" />
        </svg>
      );
    case 'everyorg':
      return (
        <svg {...svgProps}>
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
      );
    case 'apricot':
      return (
        <svg {...svgProps}>
          <circle cx="12" cy="13" r="6" />
          <path d="M12 7c0-2.5 2-4 4-4-0.5 2-2 3.5-4 4Z" />
        </svg>
      );
    case 'csv':
      return (
        <svg {...svgProps}>
          <rect x="4" y="4" width="16" height="16" rx="2.5" />
          <path d="M4 10h16M10 4v16" />
        </svg>
      );
    case 'context':
      return (
        <svg {...svgProps}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h5" />
        </svg>
      );
    case 'memory':
      return (
        <svg {...svgProps}>
          <circle cx="12" cy="12" r="3.5" />
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
        </svg>
      );
    default:
      return (
        <svg {...svgProps}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
  }
}
