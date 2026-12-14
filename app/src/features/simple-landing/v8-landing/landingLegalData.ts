import {
  PLATFORM_DISCLAIMERS,
  PRIVACY_POLICY,
  SMS_PROGRAM_TERMS,
  TERMS_OF_SERVICE,
} from '@data/legalContent';
import type { LandingLegalTab } from './scrollHelpers';

export interface LandingLegalDocumentSpec {
  id: LandingLegalTab;
  tabLabel: string;
  pageTitle: string;
  eyebrow: string;
  heading: string;
  updated: string;
  summary: string;
  content: string;
}

export const LANDING_LEGAL_TAB_ORDER: readonly LandingLegalTab[] = ['privacy', 'terms', 'legal'];

function stripLeadingDocumentHeader(markdown: string): string {
  const lines = markdown.trim().split('\n');
  let cursor = 0;

  while (cursor < lines.length && lines[cursor].trim() === '') cursor++;
  if (cursor < lines.length && lines[cursor].trim().startsWith('# ')) cursor++;

  while (cursor < lines.length && lines[cursor].trim() === '') cursor++;
  if (cursor < lines.length && /^\*\*Last Updated:/i.test(lines[cursor].trim())) cursor++;

  while (cursor < lines.length && (lines[cursor].trim() === '' || lines[cursor].trim() === '---')) {
    cursor++;
  }

  return lines.slice(cursor).join('\n').trim();
}

const CORPORATE_LEGAL_HEADER = `
## Corporate & Copyright Notice

**© 2026 Mind Light, P.B.C.** All rights reserved. Mind Light, P.B.C. is a Delaware public benefit corporation headquartered in Los Angeles, California, operating exclusively at **mindlight.studio**.

- **Legal & Privacy Notices:** legal@mindlight.studio
- **Platform Support & Record Accuracy:** support@mindlight.studio
- **Misuse & Impersonation Reports:** report@mindlight.studio
- **Jurisdiction Scope:** United States federal nonprofit rules (US-FED) and State of California charitable governance rules (US-CA)
`.trim();

const COMBINED_LEGAL_CONTENT = [
  CORPORATE_LEGAL_HEADER,
  '---',
  stripLeadingDocumentHeader(PLATFORM_DISCLAIMERS),
  '---',
  '## Text Messaging Program Terms (SMS & iMessage)',
  stripLeadingDocumentHeader(SMS_PROGRAM_TERMS),
].join('\n\n');

export const LANDING_LEGAL_DOCS: Record<LandingLegalTab, LandingLegalDocumentSpec> = {
  privacy: {
    id: 'privacy',
    tabLabel: 'Privacy',
    pageTitle: 'Privacy Policy | Mind Light',
    eyebrow: 'PRIVACY POLICY',
    heading: 'Privacy Policy',
    updated: 'November 11, 2026',
    summary:
      'How Mind Light, P.B.C. handles public directory records, isolated nonprofit workspaces, and infrastructure providers on mindlight.studio.',
    content: stripLeadingDocumentHeader(PRIVACY_POLICY),
  },
  terms: {
    id: 'terms',
    tabLabel: 'Terms',
    pageTitle: 'Terms of Service | Mind Light',
    eyebrow: 'TERMS OF SERVICE',
    heading: 'Terms of Service',
    updated: 'December 3, 2026',
    summary:
      'Governing terms for mindlight.studio, organization workspaces, human-approved Phil workflows, connectors, and flat organization plans.',
    content: stripLeadingDocumentHeader(TERMS_OF_SERVICE),
  },
  legal: {
    id: 'legal',
    tabLabel: 'Legal',
    pageTitle: 'Legal & Notices | Mind Light',
    eyebrow: 'LEGAL & NOTICES',
    heading: 'Legal, Disclaimers & Messaging',
    updated: 'November 11, 2026',
    summary:
      'Corporate and copyright notice for Mind Light, P.B.C., platform and regulatory disclosures, and carrier-verified SMS and iMessage terms.',
    content: COMBINED_LEGAL_CONTENT,
  },
};
