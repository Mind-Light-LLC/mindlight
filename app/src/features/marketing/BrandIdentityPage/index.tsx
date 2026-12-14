import React from 'react';

import { light, fonts } from './brandKitTheme';
import BrandIdentityHero from './sections/BrandIdentityHero';
import MotionShowcaseSection from './sections/MotionShowcaseSection';
import ThemePreviewSection from './sections/ThemePreviewSection';
import LogoAnalysisSection from './sections/LogoAnalysisSection';
import ColorPaletteSection from './sections/ColorPaletteSection';
import TypographySection from './sections/TypographySection';
import ToneOfVoiceSection from './sections/ToneOfVoiceSection';
import BrandIdentityFooterCta from './sections/BrandIdentityFooterCta';

/* ═══════════════════════════════════════════════════════════════
   BRAND KIT: light vellum page that copies the navbar background.
   A dynamic, hands-on tour of the brand: the mark, how the product
   moves, light and dark themes, color, type, and voice. SEO meta is
   injected globally by route via RouteMetaProvider.
   ═══════════════════════════════════════════════════════════════ */
const BrandIdentityPage = () => (
  <main
    style={{
      minHeight: '100vh',
      background: light.bg,
      color: light.ink,
      fontFamily: fonts.sans,
      overflowX: 'hidden',
    }}
  >
    <BrandIdentityHero />
    <MotionShowcaseSection />
    <ThemePreviewSection />
    <LogoAnalysisSection />
    <ColorPaletteSection />
    <TypographySection />
    <ToneOfVoiceSection />
    <BrandIdentityFooterCta />
  </main>
);

export default BrandIdentityPage;
