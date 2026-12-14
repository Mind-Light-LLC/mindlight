import React, { Suspense, useCallback, useEffect, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import {
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  HeartHandshake,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { HeroPhoneIMessage } from './HeroPhoneIMessage';
import openHeroArtwork from '../assets/mindlight-open-hero.jpg';
import { POSITION_PERSONAS, type AudienceRoleKey } from './positionPersonasData';
import styles from './agentEditorialHero.module.css';

/* eslint-disable no-restricted-syntax -- code-split embedded workspace out of initial hero chunk */
const loadEmbeddedWorkspace = () =>
  import('./EmbeddedActualWorkspace').then((m) => ({ default: m.EmbeddedActualWorkspace }));
const EmbeddedActualWorkspace = React.lazy(loadEmbeddedWorkspace);
/* eslint-enable no-restricted-syntax */

if (typeof window !== 'undefined') {
  void loadEmbeddedWorkspace();
}

const ROLE_ICONS: Record<AudienceRoleKey, LucideIcon> = {
  staff: ShieldCheck,
  board: Building2,
  foundations: Award,
  corporate: Briefcase,
  donors_volunteers: HeartHandshake,
  beneficiaries: Users,
};

interface DualPhraseSpec {
  left: string;
  right: string;
  color: string;
}

const ROLE_DUAL_PHRASES: Record<AudienceRoleKey, DualPhraseSpec> = {
  staff: { left: 'Workspace', right: 'Donor Management', color: '#be185d' },
  board: { left: 'Briefing', right: 'Board Governance', color: '#8f6b21' },
  foundations: { left: 'Coordination', right: 'Grant Fund Management', color: '#6d28d9' },
  corporate: { left: 'Record', right: 'Financial Stewardship', color: '#15803d' },
  donors_volunteers: { left: 'Layer', right: 'Volunteer Coordination', color: '#b45309' },
  beneficiaries: { left: 'Network', right: 'Community Programs', color: '#0f766e' },
};

const EMPTY_PROMPTS: Readonly<Record<string, readonly string[]>> = {};
const NOOP = () => undefined;

export interface AgentEditorialHeroProps {
  heroContentRef?: RefObject<HTMLDivElement | null>;
  activeRole: AudienceRoleKey;
  activeServiceTitle: string;
  reducedMotion?: boolean;
  onSelectRole: (role: AudienceRoleKey) => void;
  onGetStarted: () => void;
}

export function AgentEditorialHero({
  heroContentRef,
  activeRole,
  activeServiceTitle,
  reducedMotion = false,
  onSelectRole,
  onGetStarted,
}: AgentEditorialHeroProps): JSX.Element {
  const [activeRoomIdx, setActiveRoomIdx] = useState(0);
  const [philReplyOpen, setPhilReplyOpen] = useState(false);
  const [approvedKeys, setApprovedKeys] = useState<Set<string>>(() => new Set());
  const showPhonePreview = activeRole === 'donors_volunteers' || activeRole === 'beneficiaries';

  const activePhrase = ROLE_DUAL_PHRASES[activeRole] ?? {
    left: 'Workspace',
    right: activeServiceTitle,
    color: '#8f6b21',
  };

  useEffect(() => {
    setActiveRoomIdx(0);
    setPhilReplyOpen(false);
  }, [activeRole]);

  const handleSelectRoomIdx = useCallback((idx: number) => {
    setActiveRoomIdx(idx);
    setPhilReplyOpen(false);
  }, []);

  const handleApproveCard = useCallback((key: string) => {
    setApprovedKeys((prev) => new Set(prev).add(key));
  }, []);

  return (
    <div className={styles.heroBand} data-testid="agent-editorial-hero">
      <div className={styles.heroInner}>
        <div className={styles.splitHeader} ref={heroContentRef}>
          <h1 className={styles.headline}>
            The <span className={styles.frontierLit}>Frontier</span> for
            <br />
            Public Benefit
          </h1>

          <div className={styles.rightBlock}>
            <p className={styles.subhead}>
              Meet Phil, the governed always-on AI agent for public-benefit organizations and the
              communities they serve.
            </p>
            <div className={styles.ctaRow}>
              <button type="button" className={styles.primaryCta} onClick={onGetStarted}>
                <span>Get started</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
              <Link to="/login?mode=text-phil" className={styles.secondaryCta}>
                <span>Text Phil</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        <figure className={styles.heroArtworkFrame} data-testid="hero-editorial-artwork">
          <img
            src={openHeroArtwork}
            alt="Sunlit architectural illustration of six interconnected public-benefit pavilions across an open courtyard"
            className={styles.heroArtworkImage}
            loading="eager"
            decoding="async"
          />
          <figcaption className={styles.heroArtworkCaption}>
            <span className={styles.heroArtworkDot} aria-hidden="true" />
            <Link
              to="/docs"
              style={{ color: 'inherit', textDecoration: 'none' }}
              data-testid="hero-open-source-docs-link"
            >
              Open Source (AGPLv3) · Plain Mode or Phil · Deploy in Your AWS · Read Docs
            </Link>
          </figcaption>
        </figure>

        <div id="sec-community-workspace" className={styles.communityBridge}>
          <h2 className={styles.oneWorkspaceTitle}>
            <span className={styles.phraseSlot}>
              <span style={{ display: 'inline-block', whiteSpace: 'nowrap', color: '#161411' }}>
                {activePhrase.left}
              </span>
            </span>
            <span className={styles.phraseConnector}>for</span>
            <span className={styles.phraseSlot}>
              <span
                style={{
                  display: 'inline-block',
                  whiteSpace: 'nowrap',
                  color: activePhrase.color,
                }}
                data-testid="hero-service-title"
              >
                {activePhrase.right}.
              </span>
            </span>
          </h2>

          <div className={styles.roleDock} role="group" aria-label="Choose your role">
            {POSITION_PERSONAS.map((persona) => {
              const Icon = ROLE_ICONS[persona.key];
              const active = persona.key === activeRole;
              return (
                <button
                  key={persona.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectRole(persona.key)}
                  className={`${styles.rolePill} ${active ? styles.rolePillActive : ''}`}
                >
                  <span className={styles.roleIconChip} aria-hidden="true">
                    <Icon size={13} />
                  </span>
                  <span>{persona.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className={styles.showcaseFrame} data-testid="hero-gold-workspace-frame">
          <img
            src="/images/login-gold-backdrop.jpg"
            alt=""
            className={styles.backdropImage}
            loading="eager"
            decoding="async"
          />
          <div className={styles.backdropScrim} />

          {showPhonePreview ? (
            <div className={styles.phoneStage} data-testid="hero-gold-phone-stage">
              <div className={styles.phoneScaler}>
                <HeroPhoneIMessage
                  roleKey={activeRole}
                  reducedMotion={reducedMotion}
                  showIMessageApps={activeRole === 'donors_volunteers'}
                  hideComposer
                />
              </div>
            </div>
          ) : (
            <div className={styles.windowStage}>
              <div className={styles.workspaceWindow}>
                <div className={styles.workspaceScaledInner}>
                  <Suspense
                    fallback={<div className={styles.workspaceLoading} aria-hidden="true" />}
                  >
                    <EmbeddedActualWorkspace
                      stakeholderRole={activeRole}
                      activeIdx={activeRoomIdx}
                      demoBeat={0}
                      demoPlaying={false}
                      approvedKeys={approvedKeys}
                      customPromptsByTab={EMPTY_PROMPTS}
                      philReplyOpen={philReplyOpen}
                      hideActivityStrip
                      hidePreviewChrome
                      onSelectRoomIdx={handleSelectRoomIdx}
                      onTakeOver={NOOP}
                      onApproveCard={handleApproveCard}
                      onBuildCustomCard={NOOP}
                      onTogglePhilReply={setPhilReplyOpen}
                    />
                  </Suspense>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
