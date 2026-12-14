import React, { useRef, type CSSProperties } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  CreditCard,
  Heart,
  Landmark,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import type { WorkspaceStakeholderKind } from '@api';
import { brand, surface } from '@styles/palette';
import { STAKEHOLDER_SHOWCASE_TABS, type ShowcaseRoleTab } from './stakeholderShowcaseData';

const ROLE_ICONS: Readonly<Record<ShowcaseRoleTab['iconName'], LucideIcon>> = {
  Building2,
  ShieldCheck,
  Landmark,
  Briefcase,
  Heart,
  CreditCard,
};

const BAR_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '8px 12px',
  padding: '6px 8px',
  borderRadius: 18,
  background: 'rgba(255, 255, 255, 0.06)',
  border: '1px solid rgba(255, 255, 255, 0.12)',
};

const TABLIST_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'nowrap',
  alignItems: 'center',
  gap: 6,
  overflowX: 'auto',
  scrollbarWidth: 'none',
  flex: 1,
  minWidth: 0,
};

const BASE_TAB_STYLE: CSSProperties = {
  flex: 'none',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 7,
  minHeight: 36,
  padding: '0 12px',
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const CTA_LINK_STYLE: CSSProperties = {
  flex: 'none',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  minHeight: 36,
  padding: '0 14px',
  borderRadius: 999,
  background: brand.gold,
  color: 'var(--v8-ink, #09090b)',
  fontSize: 12,
  fontWeight: 800,
  textDecoration: 'none',
  whiteSpace: 'nowrap',
};

export interface StakeholderShowcaseBarProps {
  activeRole: WorkspaceStakeholderKind;
  onSelectRole: (role: WorkspaceStakeholderKind) => void;
}

export function StakeholderShowcaseBar({
  activeRole,
  onSelectRole,
}: StakeholderShowcaseBarProps): JSX.Element {
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeTab =
    STAKEHOLDER_SHOWCASE_TABS.find((t) => t.kind === activeRole) ?? STAKEHOLDER_SHOWCASE_TABS[0];

  const moveRole = (nextIdx: number) => {
    const count = STAKEHOLDER_SHOWCASE_TABS.length;
    const wrapped = (nextIdx + count) % count;
    const next = STAKEHOLDER_SHOWCASE_TABS[wrapped];
    if (!next) return;
    onSelectRole(next.kind);
    window.requestAnimationFrame(() => btnRefs.current[wrapped]?.focus());
  };

  return (
    <div style={BAR_STYLE} data-testid="stakeholder-showcase-bar">
      <div role="tablist" aria-label="Stakeholder workspace roles" style={TABLIST_STYLE}>
        {STAKEHOLDER_SHOWCASE_TABS.map((roleTab, idx) => {
          const Icon = ROLE_ICONS[roleTab.iconName];
          const selected = roleTab.kind === activeRole;
          return (
            <button
              key={roleTab.kind}
              ref={(el) => {
                btnRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              data-testid={`showcase-role-${roleTab.kind}`}
              style={{
                ...BASE_TAB_STYLE,
                background: selected ? surface.raised : 'rgba(255, 255, 255, 0.06)',
                color: selected ? 'var(--v8-ink, #09090b)' : surface.canvas,
                border: selected
                  ? `1px solid ${surface.raised}`
                  : '1px solid rgba(255, 255, 255, 0.14)',
              }}
              onClick={() => onSelectRole(roleTab.kind)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  moveRole(idx + 1);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  moveRole(idx - 1);
                } else if (e.key === 'Home') {
                  e.preventDefault();
                  moveRole(0);
                } else if (e.key === 'End') {
                  e.preventDefault();
                  moveRole(STAKEHOLDER_SHOWCASE_TABS.length - 1);
                }
              }}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{roleTab.label}</span>
            </button>
          );
        })}
      </div>

      <a href={activeTab.signupHref} style={CTA_LINK_STYLE} data-testid="showcase-role-cta">
        <span>{activeTab.ctaLabel}</span>
        <ArrowUpRight size={14} aria-hidden="true" />
      </a>
    </div>
  );
}
