import React from 'react';
import { PlatformContent, SolutionsContent, ResourcesContent } from './DropdownContent';
import type { DropdownStyles } from './DropdownContent.types';

interface DesktopDropdownProps {
  isOpen: boolean;
  dropdownHeight: string;
  dropdownStyles: DropdownStyles & { bg?: string };
  currentTheme: string;
  activeDropdown: string | null;
  renderedDropdown: string | null;
  dashboardUrl?: string;
  showDashboardLink: boolean;
  userCapabilities: string[];
  setActiveDropdown: (menu: string | null) => void;
  closeTimeoutRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  handleMouseLeave: () => void;
}

const DesktopDropdown = ({
  isOpen,
  dropdownHeight,
  dropdownStyles,
  currentTheme,
  activeDropdown,
  renderedDropdown,
  dashboardUrl,
  showDashboardLink,
  userCapabilities,
  setActiveDropdown,
  closeTimeoutRef,
  handleMouseLeave,
}: DesktopDropdownProps) => {
  return (
    <>
      <div
        onClick={() => setActiveDropdown(null)}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.4)',
          opacity: isOpen ? 1 : 0,
          pointerEvents: isOpen ? 'auto' : 'none',
          transition: 'opacity 0.35s ease',
          zIndex: 99998,
        }}
      />
      <div
        onMouseEnter={() => {
          if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
        }}
        onMouseLeave={handleMouseLeave}
        style={{
          position: 'fixed',
          top: '100px',
          left: 0,
          right: 0,
          height: isOpen ? dropdownHeight : '0px',
          overflow: 'hidden',
          background: dropdownStyles.bg,
          backdropFilter: 'blur(40px)',
          WebkitBackdropFilter: 'blur(40px)',
          borderBottom: isOpen
            ? `1px solid ${currentTheme === 'default' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'}`
            : 'none',
          boxShadow: isOpen ? '0 30px 80px rgba(0,0,0,0.3)' : '0 30px 80px rgba(0,0,0,0)',
          transition: isOpen
            ? 'height 0.6s cubic-bezier(0.23, 1, 0.32, 1), background 0.4s ease, border-color 0.4s ease, box-shadow 0.5s ease 0.05s'
            : 'height 0.4s cubic-bezier(0.55, 0, 1, 0.45), background 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease',
          zIndex: 99999,
          pointerEvents: isOpen ? 'auto' : 'none',
        }}
      >
        <div
          style={{
            display: 'grid',
            width: '100%',
            padding: '3rem 8rem 3.5rem',
            opacity: isOpen ? 1 : 0,
            transform: isOpen ? 'translateY(0)' : 'translateY(-12px)',
            transition: isOpen
              ? 'opacity 0.45s ease 0.1s, transform 0.55s cubic-bezier(0.23, 1, 0.32, 1) 0.08s'
              : 'opacity 0.2s ease, transform 0.25s ease',
          }}
        >
          {/* PLATFORM MENU */}
          <div
            style={{
              gridArea: '1 / 1 / 2 / 2',
              opacity: activeDropdown === 'platform' ? 1 : 0,
              transform:
                activeDropdown === 'platform' || activeDropdown === null
                  ? 'translateX(0)'
                  : 'translateX(-15px)',
              transition: 'opacity 0.3s ease, transform 0.4s cubic-bezier(0.32, 0.72, 0, 1)',
              pointerEvents: activeDropdown === 'platform' ? 'auto' : 'none',
              visibility:
                activeDropdown === 'platform' ||
                (activeDropdown === null && renderedDropdown === 'platform')
                  ? 'visible'
                  : 'hidden',
            }}
          >
            <PlatformContent
              styles={dropdownStyles}
              dashboardUrl={dashboardUrl}
              isNonprofitAdmin={showDashboardLink}
              onNavigate={() => setActiveDropdown(null)}
              userCapabilities={userCapabilities}
            />
          </div>

          {/* SOLUTIONS MENU */}
          <div
            style={{
              gridArea: '1 / 1 / 2 / 2',
              opacity: activeDropdown === 'solutions' ? 1 : 0,
              transform:
                activeDropdown === 'solutions' || activeDropdown === null
                  ? 'translateX(0)'
                  : activeDropdown === 'platform'
                    ? 'translateX(15px)'
                    : 'translateX(-15px)',
              transition: 'opacity 0.3s ease, transform 0.4s cubic-bezier(0.32, 0.72, 0, 1)',
              pointerEvents: activeDropdown === 'solutions' ? 'auto' : 'none',
              visibility:
                activeDropdown === 'solutions' ||
                (activeDropdown === null && renderedDropdown === 'solutions')
                  ? 'visible'
                  : 'hidden',
            }}
          >
            <SolutionsContent
              styles={dropdownStyles}
              dashboardUrl={dashboardUrl}
              isNonprofitAdmin={showDashboardLink}
              onNavigate={() => setActiveDropdown(null)}
              userCapabilities={userCapabilities}
            />
          </div>

          {/* RESOURCES MENU */}
          <div
            style={{
              gridArea: '1 / 1 / 2 / 2',
              opacity: activeDropdown === 'resources' ? 1 : 0,
              transform:
                activeDropdown === 'resources' || activeDropdown === null
                  ? 'translateX(0)'
                  : 'translateX(15px)',
              transition: 'opacity 0.3s ease, transform 0.4s cubic-bezier(0.32, 0.72, 0, 1)',
              pointerEvents: activeDropdown === 'resources' ? 'auto' : 'none',
              visibility:
                activeDropdown === 'resources' ||
                (activeDropdown === null && renderedDropdown === 'resources')
                  ? 'visible'
                  : 'hidden',
            }}
          >
            <ResourcesContent
              styles={dropdownStyles}
              onNavigate={() => setActiveDropdown(null)}
              userCapabilities={userCapabilities}
              isNonprofitAdmin={showDashboardLink}
            />
          </div>
        </div>
      </div>
    </>
  );
};

export default DesktopDropdown;
