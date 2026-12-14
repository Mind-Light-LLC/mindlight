/**
 * Navbar dropdown content panels (Platform, Solutions, Resources) — desktop mega-menus.
 */
import { useState, useRef, memo } from 'react';
import { Link } from 'react-router';
import { getPermittedNavigation, resolveNavTo } from '@/config/navigation';
import type { DropdownStyles, DropdownContentProps } from './DropdownContent.types';

// ── Shared link style helper ─────────────────────────────────────────
const makeLinkStyle = (styles: DropdownStyles) => (hoveredIdx, i) => ({
  display: 'block',
  marginBottom: '1.5rem',
  padding: '1.2rem',
  textDecoration: 'none',
  borderRadius: '16px',
  transition: 'all 0.25s ease',
  marginLeft: '-1.2rem',
  background: hoveredIdx === i ? styles.hoverBg : 'transparent',
  transform: hoveredIdx === i ? 'translateX(12px)' : 'translateX(0)',
  borderLeft: `4px solid ${hoveredIdx === i ? styles.accent : 'transparent'}`,
});

const catTitle = (styles: DropdownStyles) => ({
  fontSize: '0.6875rem',
  fontWeight: '500',
  color: styles.subText,
  textTransform: 'uppercase',
  letterSpacing: '0.15em',
  marginBottom: '2rem',
  fontFamily: '"Manrope", sans-serif',
});

const titleStyle = (styles: DropdownStyles) => ({
  fontSize: '1rem',
  fontWeight: '700',
  color: styles.text,
  marginBottom: '0.25rem',
  fontFamily: '"Manrope", sans-serif',
});

const subStyle = (styles: DropdownStyles) => ({
  fontSize: '0.8125rem',
  color: styles.subText,
  lineHeight: '1.5',
  fontFamily: '"Manrope", sans-serif',
  fontWeight: '300',
});

// ── Platform Content ─────────────────────────────────────────────────
export const PlatformContent = memo(
  ({
    styles,
    dashboardUrl,
    isNonprofitAdmin,
    onNavigate,
    userCapabilities = [],
  }: DropdownContentProps) => {
    const [hoveredIdx, setHoveredIdx] = useState(null);
    const permitted = getPermittedNavigation(userCapabilities, isNonprofitAdmin);
    const { sections, preview } = permitted.platform;
    const ls = makeLinkStyle(styles);
    const cat = catTitle(styles);
    const t = titleStyle(styles);
    const s = subStyle(styles);
    let linkIndex = 0;

    return (
      <div style={{ width: '100%', display: 'flex', gap: '4rem', justifyContent: 'center' }}>
        {sections.map((section) => {
          const startIndex = linkIndex;
          linkIndex += section.items.length;
          return (
            <div key={section.title} style={{ width: '240px' }}>
              <div style={cat}>{section.title}</div>
              {section.items.map((item, idx) => {
                const hoverId = startIndex + idx;
                const to = resolveNavTo(item, { isNonprofitAdmin, dashboardUrl }) as string;
                return (
                  <Link
                    key={item.id}
                    to={to}
                    onClick={onNavigate}
                    style={ls(hoveredIdx, hoverId)}
                    onMouseEnter={() => setHoveredIdx(hoverId)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <div style={t}>{item.label}</div>
                    <div style={s}>{item.desc}</div>
                  </Link>
                );
              })}
            </div>
          );
        })}
        <div
          style={{
            width: '300px',
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              borderRadius: '16px',
              overflow: 'hidden',
              boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
              border: `1px solid ${styles.accent}44`,
            }}
          >
            <img
              src={preview.image}
              alt={preview.alt}
              style={{ width: '100%', display: 'block' }}
            />
          </div>
          <div
            style={{
              fontSize: '0.85rem',
              fontWeight: '600',
              color: '#fff',
              fontFamily: '"Manrope", sans-serif',
              textAlign: 'center',
              lineHeight: '1.4',
            }}
          >
            {preview.caption}
          </div>
          <Link
            to={resolveNavTo(preview.cta, { isNonprofitAdmin, dashboardUrl }) as string}
            onClick={onNavigate}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              padding: '0.75rem 1.5rem',
              background: styles.accent,
              color: styles.accent === '#fff' ? '#000' : '#fff',
              borderRadius: '10px',
              textDecoration: 'none',
              fontSize: '0.8rem',
              fontWeight: '700',
              fontFamily: '"Manrope", sans-serif',
              letterSpacing: '0.05em',
              transition: 'all 0.2s ease',
            }}
          >
            {preview.cta.label} <span style={{ fontSize: '1rem' }}>→</span>
          </Link>
        </div>
      </div>
    );
  },
);
PlatformContent.displayName = 'PlatformContent';

// ── Solutions Content ────────────────────────────────────────────────
export const SolutionsContent = memo(
  ({
    styles,
    dashboardUrl,
    isNonprofitAdmin,
    onNavigate,
    userCapabilities = [],
  }: DropdownContentProps) => {
    const [hoveredIdx, setHoveredIdx] = useState(null);
    const permitted = getPermittedNavigation(userCapabilities, isNonprofitAdmin);
    const { sections, preview } = permitted.solutions;
    const ls = makeLinkStyle(styles);
    const cat = catTitle(styles);
    const t = titleStyle(styles);
    const s = subStyle(styles);
    let linkIndex = 0;

    return (
      <div style={{ width: '100%', display: 'flex', gap: '4rem', justifyContent: 'center' }}>
        {sections.map((section) => {
          const startIndex = linkIndex;
          linkIndex += section.items.length;
          return (
            <div key={section.title} style={{ width: '240px' }}>
              <div style={cat}>{section.title}</div>
              {section.items.map((item, idx) => {
                const hoverId = startIndex + idx;
                const to = resolveNavTo(item, { isNonprofitAdmin, dashboardUrl }) as string;
                return (
                  <Link
                    key={item.id}
                    to={to}
                    onClick={onNavigate}
                    style={ls(hoveredIdx, hoverId)}
                    onMouseEnter={() => setHoveredIdx(hoverId)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <div style={t}>{item.label}</div>
                    <div style={s}>{item.desc}</div>
                  </Link>
                );
              })}
            </div>
          );
        })}
        <div
          style={{
            width: '300px',
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              borderRadius: '16px',
              overflow: 'hidden',
              boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
              border: `1px solid ${styles.accent}44`,
            }}
          >
            <img
              src={preview.image}
              alt={preview.alt}
              style={{ width: '100%', display: 'block' }}
            />
          </div>
          <div
            style={{
              fontSize: '0.85rem',
              fontWeight: '600',
              color: styles.text,
              fontFamily: '"Manrope", sans-serif',
              textAlign: 'center',
              lineHeight: '1.4',
            }}
          >
            {preview.caption}
          </div>
          <Link
            to={preview.cta.to}
            onClick={onNavigate}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              padding: '0.75rem 1.5rem',
              background: styles.accent,
              color: styles.accent === '#fff' ? '#000' : '#fff',
              borderRadius: '10px',
              textDecoration: 'none',
              fontSize: '0.8rem',
              fontWeight: '700',
              fontFamily: '"Manrope", sans-serif',
              letterSpacing: '0.05em',
              transition: 'all 0.2s ease',
            }}
          >
            {preview.cta.label} <span style={{ fontSize: '1rem' }}>→</span>
          </Link>
        </div>
      </div>
    );
  },
);
SolutionsContent.displayName = 'SolutionsContent';

// ── Resources Content ────────────────────────────────────────────────
export const ResourcesContent = memo(
  ({ styles, onNavigate, userCapabilities = [], isNonprofitAdmin }: DropdownContentProps) => {
    const [hoveredIdx, setHoveredIdx] = useState(null);
    const [expandedId, setExpandedId] = useState(null);
    const collapseTimeoutRef = useRef(null);
    const permitted = getPermittedNavigation(userCapabilities, isNonprofitAdmin);
    const { sections } = permitted.resources;
    const cat = { ...catTitle(styles), letterSpacing: '0.2em', marginBottom: '2.5rem' };
    const t = titleStyle(styles);
    const s = subStyle(styles);
    const ls = makeLinkStyle(styles);
    let linkIndex = 0;

    const expandItem = (id) => {
      if (collapseTimeoutRef.current) clearTimeout(collapseTimeoutRef.current);
      setExpandedId(id);
    };

    const scheduleCollapse = () => {
      collapseTimeoutRef.current = setTimeout(() => setExpandedId(null), 400);
    };

    return (
      <div
        style={{
          width: '100%',
          display: 'flex',
          gap: '4rem',
          justifyContent: 'center',
          paddingBottom: '1.5rem',
        }}
      >
        {sections.map((section) => {
          const startIndex = linkIndex;
          linkIndex += section.items.length;
          return (
            <div key={section.title} style={{ width: '280px' }}>
              <div style={cat}>{section.title}</div>
              {section.items.map((item, idx) => {
                const hoverId = startIndex + idx;
                const hasChildren = item.children && item.children.length > 0;
                const isExpanded = expandedId === item.id;
                return (
                  <div key={item.id}>
                    <Link
                      to={item.to}
                      onClick={onNavigate}
                      style={ls(hoveredIdx, hoverId)}
                      onMouseEnter={() => {
                        setHoveredIdx(hoverId);
                        if (hasChildren) expandItem(item.id);
                      }}
                      onMouseLeave={() => {
                        setHoveredIdx(null);
                        if (hasChildren) scheduleCollapse();
                      }}
                    >
                      <div style={t}>{item.label}</div>
                      <div style={s}>{item.desc}</div>
                    </Link>
                    {/* Sub-dropdown for items with children */}
                    {hasChildren && (
                      <div
                        onMouseEnter={() => {
                          expandItem(item.id);
                          setHoveredIdx(hoverId);
                        }}
                        onMouseLeave={() => {
                          scheduleCollapse();
                          setHoveredIdx(null);
                        }}
                        style={{
                          maxHeight: isExpanded ? '220px' : '0px',
                          opacity: isExpanded ? 1 : 0,
                          overflow: 'hidden',
                          transition: isExpanded
                            ? 'max-height 0.55s cubic-bezier(0.23, 1, 0.32, 1), opacity 0.4s ease 0.05s'
                            : 'max-height 0.35s cubic-bezier(0.55, 0, 1, 0.45), opacity 0.2s ease',
                          marginLeft: '0.5rem',
                          borderLeft: `2px solid ${styles.accent}44`,
                          paddingLeft: '1rem',
                          paddingTop: isExpanded ? '0.35rem' : '0',
                        }}
                      >
                        {item.children.map((child, childIdx) => (
                          <Link
                            key={child.id}
                            to={child.to}
                            onClick={onNavigate}
                            style={{
                              display: 'block',
                              padding: '0.5rem 0.8rem',
                              marginBottom: '0.25rem',
                              textDecoration: 'none',
                              borderRadius: '8px',
                              opacity: isExpanded ? 1 : 0,
                              transform: isExpanded ? 'translateY(0)' : 'translateY(-8px)',
                              transition: isExpanded
                                ? `opacity 0.35s ease ${0.1 + childIdx * 0.1}s, transform 0.4s cubic-bezier(0.23, 1, 0.32, 1) ${0.08 + childIdx * 0.1}s, background 0.2s ease`
                                : 'opacity 0.15s ease, transform 0.15s ease, background 0.2s ease',
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.background = styles.hoverBg;
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.background = 'transparent';
                            }}
                          >
                            <div
                              style={{
                                fontSize: '0.8rem',
                                fontWeight: '600',
                                color: styles.text,
                                fontFamily: '"Manrope", sans-serif',
                              }}
                            >
                              {child.label}
                            </div>
                            <div
                              style={{
                                fontSize: '0.7rem',
                                color: styles.subText,
                                fontFamily: '"Manrope", sans-serif',
                                fontWeight: '300',
                              }}
                            >
                              {child.desc}
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    );
  },
);
ResourcesContent.displayName = 'ResourcesContent';
