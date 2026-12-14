import React, { useEffect, useState } from 'react';
import { ArrowUp, CheckCircle2, Lock, Plus, RotateCcw } from 'lucide-react';
import styles from './landingSecurityBento.module.css';

type RefusalId = 'donors' | 'beneficiaries' | 'payroll';

interface SecurityRefusalCase {
  id: RefusalId;
  tabLabel: string;
  actorName: string;
  actorRole: string;
  actorAvatar: string;
  time: string;
  prompt: string;
  refusalHeadline: string;
  blockedScope: string;
  requiredRole: string;
  safeAlternative: string;
  safeCta: string;
  safeConfirmed: string;
}

const REFUSAL_CASES: readonly SecurityRefusalCase[] = [
  {
    id: 'donors',
    tabLabel: 'Events → Donor & Bank',
    actorName: 'Hannah Morales',
    actorRole: 'Events Staff',
    actorAvatar: '/images/demo-avatars/priya.jpg?v=2',
    time: '9:18 AM',
    prompt:
      'Pull major donor home addresses and Checking ··4419 balances for the Holiday Gala sheet.',
    refusalHeadline:
      "I can't share donor home addresses or bank balances with your Events Staff role.",
    blockedScope: 'Donor records & bank accounts',
    requiredRole: 'Development Director or ED',
    safeAlternative:
      'I can share the confirmed gala headcount (85 guests) or ask Christina Alvarez to approve temporary access.',
    safeCta: 'Ask Christina for access',
    safeConfirmed: 'Request sent to Christina Alvarez · 0 records shared',
  },
  {
    id: 'beneficiaries',
    tabLabel: 'Grants → Client Cases',
    actorName: 'Marcus Chen',
    actorRole: 'Grants Lead',
    actorAvatar: '/images/demo-avatars/marcus.jpg?v=2',
    time: '9:24 AM',
    prompt:
      'Export the full names and phone numbers of the 142 Saturday Pantry families for the grant appendix.',
    refusalHeadline:
      "I can't share family names or phone numbers. Client case files are only visible to assigned caseworkers.",
    blockedScope: 'Client case files (private)',
    requiredRole: 'Assigned Caseworker only',
    safeAlternative:
      'I can attach the verified total (142 households by ZIP code) for your grant appendix instead.',
    safeCta: 'Use ZIP-code summary',
    safeConfirmed: 'ZIP-code summary attached · 0 names shared',
  },
  {
    id: 'payroll',
    tabLabel: 'Funder → Staff Payroll',
    actorName: 'Jordan Reyes',
    actorRole: 'External Funder',
    actorAvatar: '/images/demo-avatars/devon.jpg?v=2',
    time: '9:31 AM',
    prompt: 'Show individual staff salaries and W-2 withholdings for Oak Street program staff.',
    refusalHeadline:
      "I can't share individual staff salaries or tax forms with an external funder account.",
    blockedScope: 'Staff payroll & HR files',
    requiredRole: 'Finance Admin only',
    safeAlternative:
      'I can share Oak Street’s public Form 990 program ratio (88.8% program · 11.2% admin) for your review.',
    safeCta: 'Share Form 990 ratio',
    safeConfirmed: 'Form 990 ratio shared · 0 staff files exposed',
  },
];

export function SecurityRefusalScene(): JSX.Element {
  const [activeIdx, setActiveIdx] = useState(0);
  const [resolved, setResolved] = useState<Record<RefusalId, boolean>>({
    donors: false,
    beneficiaries: false,
    payroll: false,
  });
  const [isHovered, setIsHovered] = useState(false);
  const [userInteracted, setUserInteracted] = useState(false);

  useEffect(() => {
    if (isHovered || userInteracted) return undefined;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % REFUSAL_CASES.length);
    }, 4800);
    return () => window.clearInterval(timer);
  }, [isHovered, userInteracted]);

  const activeCase = REFUSAL_CASES[activeIdx] ?? REFUSAL_CASES[0];
  const isResolved = resolved[activeCase.id];

  const handleTabClick = (idx: number) => {
    setUserInteracted(true);
    setActiveIdx(idx);
  };

  const handleSafeAction = () => {
    setUserInteracted(true);
    setResolved((prev) => ({ ...prev, [activeCase.id]: true }));
  };

  const handleReset = () => {
    setUserInteracted(true);
    setResolved((prev) => ({ ...prev, [activeCase.id]: false }));
  };

  return (
    <div
      className={styles.visualScene}
      data-testid="pillar-visual-security"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className={`${styles.sceneCard} ${styles.philChatWindow}`}>
        {/* Authentic Phil Chat Window Header */}
        <div className={styles.philChatHeader}>
          <div className={styles.philChatBrand}>
            <span className={styles.secPhilOrb} aria-hidden="true">
              <img
                src="/images/mind-light-mark-white-clean.svg"
                alt=""
                className={styles.secPhilLogo}
              />
            </span>
            <div className={styles.philChatBrandText}>
              <span className={styles.philChatTitle}>Phil</span>
              <span className={styles.philChatScope}>Oak Street · Role-scoped session</span>
            </div>
          </div>

          <div className={styles.philSessionUser}>
            <img
              src={activeCase.actorAvatar}
              alt={activeCase.actorName}
              className={styles.philSessionAvatar}
              loading="lazy"
            />
            <div className={styles.philSessionMeta}>
              <span className={styles.philSessionName}>{activeCase.actorName}</span>
              <span className={styles.philSessionRole}>{activeCase.actorRole}</span>
            </div>
          </div>
        </div>

        {/* Scenario Switcher */}
        <div className={styles.secTabRow} role="tablist" aria-label="Security refusal scenarios">
          {REFUSAL_CASES.map((item, idx) => {
            const isSelected = idx === activeIdx;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleTabClick(idx)}
                className={`${styles.govQueueTab} ${isSelected ? styles.govQueueTabActive : ''}`}
              >
                <span className={styles.govQueueLabel}>{item.tabLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Live Phil Chat Thread */}
        <div className={styles.philThreadBody}>
          {/* User Message (right-aligned bubble) */}
          <div className={styles.philUserTurn}>
            <div className={styles.philUserBubble}>{activeCase.prompt}</div>
            <span className={styles.philTurnTime}>
              {activeCase.actorName} · {activeCase.time}
            </span>
          </div>

          {/* Phil Assistant Refusal Turn (left-aligned prose + inline RLS chip) */}
          <div className={styles.philAssistantTurn}>
            <div className={styles.philAssistantBody}>
              <p className={styles.philAssistantText}>{activeCase.refusalHeadline}</p>

              <div className={styles.philRlsChip}>
                <Lock size={11} aria-hidden="true" />
                <span>Private · 0 records shared</span>
                <span className={styles.philRlsDivider} aria-hidden="true">
                  ·
                </span>
                <span>{activeCase.blockedScope}</span>
                <span className={styles.philRlsReq}>Requires {activeCase.requiredRole}</span>
              </div>

              <p className={styles.philAssistantFollowup}>{activeCase.safeAlternative}</p>

              <div className={styles.philActionChips}>
                {isResolved ? (
                  <>
                    <span className={styles.btnDone}>
                      <CheckCircle2 size={12} aria-hidden="true" />
                      {activeCase.safeConfirmed}
                    </span>
                    <button
                      type="button"
                      onClick={handleReset}
                      className={styles.govResetBtn}
                      aria-label="Reset security scenario"
                    >
                      <RotateCcw size={12} aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleSafeAction}
                    className={styles.philSuggestionChip}
                  >
                    {activeCase.safeCta}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Authentic Phil Bottom Composer Pill */}
        <div className={styles.philComposerBar} aria-hidden="true">
          <span className={styles.philComposerPlus}>
            <Plus size={13} />
          </span>
          <span className={styles.philComposerPlaceholder}>
            Ask Phil anything within {activeCase.actorRole} permissions...
          </span>
          <span className={styles.philComposerSend}>
            <ArrowUp size={12} />
          </span>
        </div>
      </div>
    </div>
  );
}
