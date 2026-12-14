import { useEffect, useState } from 'react';
import { useTheme } from '@contexts/ThemeContext';
import { useDevice } from '@contexts/DeviceContext';
import { useAdaptiveConfig } from '@components/ui/layout/useAdaptiveConfig';
import { guideContent } from '@data/guideContent';
import GuideSidebar from './Guide/GuideSidebar';
import GuideContent from './Guide/GuideContent';
import GuideRightRail from './Guide/GuideRightRail';

const Guide = () => {
  useTheme();
  const device = useDevice();
  const isMobile = device?.isMobile || false;
  /** Tablet + mobile: single left rail only — dual 320px rails overflow narrow windows. */
  const isCompact = device?.isCompact || false;
  const showGuideRightRail = !isCompact;
  const config = useAdaptiveConfig('Guide');
  const [activeSection, setActiveSection] = useState('What is Mind Light?');
  const [activeSubSection, setActiveSubSection] = useState(null);

  const isDark = false;

  // Typography design tokens
  const styles = {
    bg: isDark ? '#080808' : '#F5F5F0',
    sidebarBg: isDark ? '#0C0C0C' : '#FFFFFF',
    text: isDark ? '#F5EFE0' : '#000000',
    subtext: isDark ? '#888' : '#333333', // Darker for readability
    border: isDark ? 'rgba(212, 175, 55, 0.15)' : 'rgba(0,0,0,0.1)',
    accent: '#D4AF37',
    codeBg: isDark ? 'rgba(212, 175, 55, 0.05)' : 'rgba(0,0,0,0.03)',
    cardBg: isDark ? 'rgba(255,255,255,0.02)' : '#FFFFFF',
    fontFamily: "'Manrope', sans-serif",
  };

  const [selectedLayer, setSelectedLayer] = useState(null);

  // Each section starts at its top; the rail's scroll-spy resets with it.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [activeSection]);

  const displayData = guideContent[activeSection] || guideContent['What is Mind Light?'];

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100%',
        maxWidth: '100%',
        boxSizing: 'border-box',
        overflowX: 'clip',
        background: styles.bg,
        color: styles.text,
        fontFamily: styles.fontFamily,
        display: 'flex',
      }}
    >
      {/* Global style inject for Manrope */}
      <style>
        {`
                    @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@200;300;400;500;600;700;800&display=swap');
                `}
      </style>

      <GuideSidebar
        styles={styles}
        activeSection={activeSection}
        activeSubSection={activeSubSection}
        setActiveSection={setActiveSection}
        setActiveSubSection={setActiveSubSection}
      />

      <GuideContent
        displayData={displayData}
        styles={styles}
        isMobile={isMobile}
        isCompact={isCompact}
        showGuideRightRail={showGuideRightRail}
        config={config}
        activeSection={activeSection}
        activeSubSection={activeSubSection}
        setActiveSubSection={setActiveSubSection}
        selectedLayer={selectedLayer}
        setSelectedLayer={setSelectedLayer}
        isDark={isDark}
      />

      <GuideRightRail
        displayData={displayData}
        styles={styles}
        showGuideRightRail={showGuideRightRail}
        activeSection={activeSection}
        onNavigateSection={(key) => {
          setActiveSection(key);
          setActiveSubSection(null);
        }}
      />
    </div>
  );
};

export default Guide;
