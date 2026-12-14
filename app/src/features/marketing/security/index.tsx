import React from 'react';

import { sec } from './securityTheme';
import SecurityHero from './sections/SecurityHero';
import AssuranceStatements from './sections/AssuranceStatements';
import ClearancesSection from './sections/ClearancesSection';
import DataGovernanceMap from './sections/DataGovernanceMap';
import CoverageCharts from './sections/CoverageCharts';
import PracticesGrid from './sections/PracticesGrid';
import SecurityFooterCta from './sections/SecurityFooterCta';

/* ═══════════════════════════════════════════════════════════════
   SECURITY: light vellum page that copies the navbar background.
   The seven ED statements in securityClaims.ts are the sales copy.
   SEO meta is injected by route via RouteMetaProvider.
   ═══════════════════════════════════════════════════════════════ */
const SecurityPage = () => (
  <main
    style={{
      minHeight: '100vh',
      background: sec.bg,
      color: sec.ink,
      fontFamily: sec.font,
      overflowX: 'hidden',
    }}
  >
    <SecurityHero />
    <AssuranceStatements />
    <ClearancesSection />
    <DataGovernanceMap />
    <CoverageCharts />
    <PracticesGrid />
    <SecurityFooterCta />
  </main>
);

export default SecurityPage;
