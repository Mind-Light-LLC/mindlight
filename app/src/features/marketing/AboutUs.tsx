import React from 'react';

import { aboutTheme } from './about-us/aboutTheme';
import { HeroSection } from './about-us/HeroSection';
import { LetterSection } from './about-us/LetterSection';
import { PhilanthropyTimeline } from './about-us/PhilanthropyTimeline';
import { ClosingSection } from './about-us/ClosingSection';

/* ═══════════════════════════════════════════════════════════════
   ABOUT US: light vellum page that matches the navbar.
   A founder letter, then an interactive walk through the history
   of philanthropy, closing on Mind Light's place in the next era.
   SEO meta is injected globally by route via RouteMetaProvider.
   ═══════════════════════════════════════════════════════════════ */
const AboutUs = () => (
  <main
    style={{
      minHeight: '100vh',
      background: aboutTheme.bg,
      color: aboutTheme.ink,
      fontFamily: aboutTheme.font,
      overflowX: 'hidden',
    }}
  >
    <HeroSection />
    <LetterSection />
    <PhilanthropyTimeline />
    <ClosingSection />
  </main>
);

export default AboutUs;
