import React from 'react';
import { motion } from 'framer-motion';
import { FaChevronRight } from 'react-icons/fa';
import { guideContent } from '@data/guideContent';
import { sections, guideSidebarTop, guideSidebarHeight, type GuideStyles } from './constants';

interface GuideSidebarProps {
  styles: GuideStyles;
  activeSection: string;
  activeSubSection: string | null;
  setActiveSection: (key: string) => void;
  setActiveSubSection: (id: string | null) => void;
}

const GuideSidebar = ({
  styles,
  activeSection,
  activeSubSection,
  setActiveSection,
  setActiveSubSection,
}: GuideSidebarProps) => {
  return (
    /* Navigation Drawer — below global Navbar; assistant stays visible (not scrolled away). */
    <div
      style={{
        width: '320px',
        background: styles.sidebarBg,
        borderRight: `1px solid ${styles.border}`,
        position: 'fixed',
        top: guideSidebarTop,
        left: 0,
        height: guideSidebarHeight,
        zIndex: 9,
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          paddingLeft: '1.5rem',
          paddingRight: '1.5rem',
          paddingBottom: '2.5rem',
          paddingTop: '1.25rem',
        }}
      >
        {sections.map((section) => (
          <div key={section.title} style={{ marginBottom: '2.5rem' }}>
            <div
              style={{
                fontSize: '0.75rem',
                color: styles.accent,
                letterSpacing: '3px',
                marginBottom: '1.2rem',
                fontWeight: '700',
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                textTransform: 'uppercase',
              }}
            >
              <section.icon size={14} /> {section.title}
            </div>
            {section.items.map((item) => (
              <React.Fragment key={item}>
                <div
                  onClick={() => {
                    setActiveSection(item);
                    setActiveSubSection(null); // Reset sub-section when switching main sections
                  }}
                  style={{
                    fontSize: '0.85rem',
                    padding: '8px 12px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    background: activeSection === item ? styles.codeBg : 'transparent',
                    color: activeSection === item ? styles.accent : styles.subtext,
                    border:
                      activeSection === item
                        ? `1px solid ${styles.accent}44`
                        : '1px solid transparent',
                    marginBottom: '6px',
                    transition: 'all 0.2s',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontWeight: activeSection === item ? '700' : '400',
                  }}
                >
                  {item.toUpperCase()}
                  {activeSection === item && <FaChevronRight size={8} />}
                </div>
                {activeSection === item && guideContent[item]?.subSections && (
                  <div
                    style={{
                      marginLeft: '1rem',
                      borderLeft: `1px solid ${styles.border}`,
                      marginBottom: '1rem',
                      paddingLeft: '1rem',
                    }}
                  >
                    {guideContent[item].subSections.map((sub) => (
                      <motion.div
                        key={sub.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        onClick={() => setActiveSubSection(sub.id)}
                        style={{
                          fontSize: '0.75rem',
                          padding: '6px 0',
                          cursor: 'pointer',
                          color: activeSubSection === sub.id ? styles.accent : styles.subtext,
                          fontWeight: activeSubSection === sub.id ? '700' : '400',
                          letterSpacing: '0.5px',
                        }}
                      >
                        {sub.title}
                      </motion.div>
                    ))}
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

export default GuideSidebar;
