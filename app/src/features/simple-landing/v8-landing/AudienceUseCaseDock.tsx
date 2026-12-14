import React from 'react';
import {
  Award,
  Briefcase,
  Building2,
  HeartHandshake,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import styles from './heroDevices.module.css';
import { POSITION_PERSONAS, type AudienceRoleKey } from './positionPersonasData';

interface UseCaseVisualMeta {
  subtitle: string;
  accent: string;
  screenTitle: string;
  metricLabel: string;
  metricValue: string;
  pillText: string;
  barPct: number;
  icon: LucideIcon;
}

const USE_CASE_META: Record<AudienceRoleKey, UseCaseVisualMeta> = {
  staff: {
    subtitle: 'Grants, sign-offs & ops',
    accent: '#ebc969',
    screenTitle: 'Needs your sign-off',
    metricLabel: 'CA Youth Grant + Invoice #4812',
    metricValue: '2 staged',
    pillText: 'Approve in 1 tap',
    barPct: 78,
    icon: ShieldCheck,
  },
  board: {
    subtitle: 'Runway, funds & 990',
    accent: '#6ee7b7',
    screenTitle: 'Board Finance Posture',
    metricLabel: 'Operating vs. Restricted',
    metricValue: '$184.4K · 5.4 mo',
    pillText: 'FY25 990 Verified',
    barPct: 64,
    icon: Building2,
  },
  foundations: {
    subtitle: 'Milestones & award proof',
    accent: '#d8b4fe',
    screenTitle: 'Alameda MLF-014',
    metricLabel: 'Direct Meals Drawdown',
    metricValue: '64% · 0 disallowed',
    pillText: 'Citations Linked',
    barPct: 64,
    icon: Award,
  },
  corporate: {
    subtitle: 'Matching & CSR shifts',
    accent: '#fb923c',
    screenTitle: 'Employee Match Pool',
    metricLabel: 'Sat Pantry · 1:1 Match',
    metricValue: '$34.5K · 184 hrs',
    pillText: 'AB 488 Verified',
    barPct: 74,
    icon: Briefcase,
  },
  donors_volunteers: {
    subtitle: 'Receipts & pantry shifts',
    accent: '#7dd3fc',
    screenTitle: 'Supporter & Shift Hub',
    metricLabel: 'Sat Shift · 501(c)(3) Receipt',
    metricValue: 'Sat 8:30 AM · $5K',
    pillText: 'Apple Wallet Live',
    barPct: 86,
    icon: HeartHandshake,
  },
  beneficiaries: {
    subtitle: 'Benefits, pantry & family',
    accent: '#5eead4',
    screenTitle: 'Community Benefits Pass',
    metricLabel: 'Pantry Pickup · Reading Lab',
    metricValue: 'Sat 9 AM · $280 Credit',
    pillText: 'Private & Verified',
    barPct: 92,
    icon: Users,
  },
};

export interface AudienceUseCaseDockProps {
  activeRole: AudienceRoleKey;
  onSelectRole: (role: AudienceRoleKey) => void;
}

export function AudienceUseCaseDock({
  activeRole,
  onSelectRole,
}: AudienceUseCaseDockProps): JSX.Element {
  return (
    <div className={styles.useCaseDock} role="group" aria-label="Choose your role">
      {POSITION_PERSONAS.map((persona) => {
        const meta = USE_CASE_META[persona.key];
        const Icon = meta.icon;
        const active = persona.key === activeRole;

        return (
          <div key={persona.key} className={styles.useCaseItemWrap}>
            <button
              type="button"
              aria-pressed={active}
              onClick={() => onSelectRole(persona.key)}
              className={`${styles.useCaseCardBtn} ${active ? styles.useCaseCardBtnActive : ''}`}
              style={{ ['--card-accent' as string]: meta.accent }}
            >
              <span className={styles.useCaseIconBox} style={{ color: meta.accent }}>
                <Icon size={16} aria-hidden={true} />
              </span>
              <span className={styles.useCaseTextCol}>
                <span className={styles.useCaseLabel}>{persona.label}</span>
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
