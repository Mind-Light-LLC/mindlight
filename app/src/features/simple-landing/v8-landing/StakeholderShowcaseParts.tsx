import React from 'react';
import {
  BarChart3,
  Building2,
  Calendar,
  ChevronDown,
  ChevronRight,
  CreditCard,
  DollarSign,
  FileText,
  Globe,
  Heart,
  KeyRound,
  Layers,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  Plus,
  Route,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { CatalogIconName, StakeholderRoomDefinition } from '@api';
import { brand, semantic, workspaceAccent } from '@styles/palette';
import type { ShowcaseCardMetric, ShowcaseRoleProfile } from './stakeholderShowcaseData';
import styles from './stakeholderShowcase.module.css';

export const CATALOG_LUCIDE_ICONS: Readonly<Record<CatalogIconName, LucideIcon>> = {
  LayoutDashboard,
  DollarSign,
  Heart,
  Layers,
  FileText,
  Users,
  ShieldCheck,
  Calendar,
  Globe,
  Megaphone,
  MessageCircle,
  BarChart3,
  Route,
  Building2,
  Zap,
  KeyRound,
  CreditCard,
  Sparkles,
};

const CHART_STROKES = [
  semantic.successDeep,
  workspaceAccent.campaigns,
  brand.gold,
  workspaceAccent.grants,
] as const;

export function ShowcaseSvgChart({ metric }: { metric: ShowcaseCardMetric }): JSX.Element {
  const pts = metric.series;
  const max = Math.max(1, ...pts.map((p) => p.value));

  if (metric.chartKind === 'donut') {
    const total = Math.max(
      1,
      pts.reduce((acc, p) => acc + p.value, 0),
    );
    let offset = 0;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <svg width="56" height="56" viewBox="0 0 42 42" aria-hidden="true">
          <circle cx="21" cy="21" r="15.9" fill="none" stroke="var(--ss-well)" strokeWidth="5.5" />
          {pts.map((p, idx) => {
            const pct = (p.value / total) * 100;
            const cur = offset;
            offset += pct;
            return (
              <circle
                key={p.label}
                cx="21"
                cy="21"
                r="15.9"
                fill="none"
                stroke={CHART_STROKES[idx % CHART_STROKES.length]}
                strokeWidth="5.5"
                strokeDasharray={`${pct} ${100 - pct}`}
                strokeDashoffset={25 - cur}
              />
            );
          })}
        </svg>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, flex: 1, fontSize: 11.5 }}>
          {pts.map((p, idx) => (
            <div key={p.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 99,
                    background: CHART_STROKES[idx % CHART_STROKES.length],
                  }}
                />
                {p.label}
              </span>
              <strong>{p.formatted}</strong>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (metric.chartKind === 'sparkline') {
    const coords = pts
      .map((p, i) => {
        const x = pts.length === 1 ? 80 : Math.round((i / (pts.length - 1)) * 148) + 6;
        const y = Math.round(34 - (p.value / max) * 26);
        return `${x},${y}`;
      })
      .join(' ');
    return (
      <svg width="100%" height="38" viewBox="0 0 160 40" aria-hidden="true">
        <polyline
          fill="none"
          stroke={workspaceAccent.campaigns}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={coords}
        />
      </svg>
    );
  }

  if (metric.chartKind === 'meters') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        {pts.map((p, idx) => (
          <div key={p.label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
              <span>{p.label}</span>
              <strong>{p.formatted}</strong>
            </div>
            <div
              style={{
                height: 6,
                borderRadius: 99,
                background: 'var(--ss-well)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${Math.min(100, Math.round((p.value / max) * 100))}%`,
                  height: '100%',
                  borderRadius: 99,
                  background: CHART_STROKES[idx % CHART_STROKES.length],
                }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <svg width="100%" height="42" viewBox="0 0 160 44" aria-hidden="true">
      {pts.map((p, idx) => {
        const barW = Math.floor(136 / Math.max(1, pts.length)) - 6;
        const x = 8 + idx * (barW + 8);
        const h = Math.max(6, Math.round((p.value / max) * 28));
        return (
          <g key={p.label}>
            <rect
              x={x}
              y={32 - h}
              width={barW}
              height={h}
              rx={4}
              fill={CHART_STROKES[idx % CHART_STROKES.length]}
            />
            <text x={x + barW / 2} y={42} textAnchor="middle" fontSize="8.5" fill="currentColor">
              {p.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export interface StakeholderShowcaseRailProps {
  roleLabel: string;
  profile: ShowcaseRoleProfile;
  primaryRooms: readonly StakeholderRoomDefinition[];
  moreRooms: readonly StakeholderRoomDefinition[];
  activeRoomKey: string;
  moreOpen: boolean;
  onSelectRoom: (roomKey: string) => void;
  onToggleMore: () => void;
  onOpenGenesis: () => void;
  onOpenCitedMemory: () => void;
}

export function StakeholderShowcaseRail({
  roleLabel,
  profile,
  primaryRooms,
  moreRooms,
  activeRoomKey,
  moreOpen,
  onSelectRoom,
  onToggleMore,
  onOpenGenesis,
  onOpenCitedMemory,
}: StakeholderShowcaseRailProps): JSX.Element {
  const PrimaryRoleIcon = CATALOG_LUCIDE_ICONS[primaryRooms[0]?.iconName ?? 'LayoutDashboard'];

  return (
    <aside aria-label={`${roleLabel} workspace navigation`} className={styles.stageRail}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className={styles.railIdentity}>
          <PrimaryRoleIcon size={18} aria-hidden="true" />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 800 }}>{profile.principalName}</div>
            <div style={{ fontSize: 11, fontWeight: 600 }}>{profile.principalSub}</div>
          </div>
        </div>

        <div className={styles.railGroup} role="group" aria-label="Primary rooms">
          {primaryRooms.map((rm) => {
            const Icon = CATALOG_LUCIDE_ICONS[rm.iconName];
            return (
              <button
                key={rm.key}
                type="button"
                aria-current={rm.key === activeRoomKey ? 'page' : undefined}
                className={styles.railBtn}
                onClick={() => onSelectRoom(rm.key)}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{rm.label}</span>
              </button>
            );
          })}
        </div>

        {moreRooms.length > 0 ? (
          <div className={styles.railGroup}>
            <button
              type="button"
              aria-expanded={moreOpen}
              className={styles.railBtn}
              onClick={onToggleMore}
            >
              {moreOpen ? (
                <ChevronDown size={14} aria-hidden="true" />
              ) : (
                <ChevronRight size={14} aria-hidden="true" />
              )}
              <span>More ({moreRooms.length})</span>
            </button>
            {moreOpen
              ? moreRooms.map((rm) => {
                  const Icon = CATALOG_LUCIDE_ICONS[rm.iconName];
                  return (
                    <button
                      key={rm.key}
                      type="button"
                      aria-current={rm.key === activeRoomKey ? 'page' : undefined}
                      className={styles.railBtn}
                      onClick={() => onSelectRoom(rm.key)}
                    >
                      <Icon size={15} aria-hidden="true" />
                      <span>{rm.label}</span>
                    </button>
                  );
                })
              : null}
          </div>
        ) : null}

        <button
          type="button"
          className={styles.newWsBtn}
          data-testid="showcase-new-workspace-btn"
          onClick={onOpenGenesis}
        >
          <Plus size={14} aria-hidden="true" />
          <span>New workspace</span>
        </button>
      </div>

      <div className={styles.railGroup} aria-label="Workspace utilities">
        <button type="button" className={styles.railBtn} onClick={onOpenCitedMemory}>
          <span>Cited Memory &amp; Scope</span>
        </button>
      </div>
    </aside>
  );
}
