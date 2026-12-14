import { useState, useEffect, useRef, useCallback, type CSSProperties } from 'react';
import { Activity, AlertCircle, Check } from 'lucide-react';
import { colors } from '@styles/tokens';
import { accentForTab } from '@features/phil';
import styles from './agentOrbs.module.css';
import { workspaceLabelForTab, type AgentKineticEmotion, type AgentOrbPhase } from './types';

const ORB_HOVER_MOVES = ['blooming', 'excited', 'wobbling', 'nodding', 'spinning'] as const;
type OrbHoverMove = (typeof ORB_HOVER_MOVES)[number];

/**
 * One agent task indicator: a 44px button holding a flat rounded-square line icon
 * tinted by the acting workspace's accent token, with live step telemetry on hover.
 */

export interface AgentOrbProps {
  taskId: string;
  title: string;
  workspaceTabId: string;
  phase: AgentOrbPhase;
  reducedMotion: boolean;
  onActivate: (taskId: string) => void;
  createdAt?: string;
  currentStep?: string | null;
  kineticEmotion?: AgentKineticEmotion;
}

/** Deterministic per-task phase offset so concurrent indicators do not pulse in lockstep. */
export function orbPhaseDelaySeconds(taskId: string): number {
  let hash = 0;
  for (let i = 0; i < taskId.length; i += 1) {
    hash = (hash + taskId.charCodeAt(i)) % 8;
  }
  return hash * 0.15;
}

export function formatElapsedSeconds(totalSeconds: number): string {
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) {
    return `${minutes}m ${seconds}s`;
  }
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return `${hours}h ${remMinutes}m`;
}

export function useElapsedSeconds(createdAt?: string, active = false): number {
  const [elapsed, setElapsed] = useState<number>(() => {
    if (!createdAt) return 0;
    const createdMs = Date.parse(createdAt);
    return Number.isNaN(createdMs) ? 0 : Math.max(0, Math.floor((Date.now() - createdMs) / 1000));
  });

  useEffect(() => {
    if (!active || !createdAt) return undefined;
    const interval = setInterval(() => {
      const createdMs = Date.parse(createdAt);
      if (!Number.isNaN(createdMs)) {
        setElapsed(Math.max(0, Math.floor((Date.now() - createdMs) / 1000)));
      }
    }, 1000);
    return () => {
      clearInterval(interval);
    };
  }, [createdAt, active]);

  return elapsed;
}

const PHASE_COPY: Record<AgentOrbPhase, string> = {
  running: 'running',
  done: 'finished',
  failed: 'failed',
};

export function AgentOrb({
  taskId,
  title,
  workspaceTabId,
  phase,
  reducedMotion,
  onActivate,
  createdAt,
  currentStep,
  kineticEmotion,
}: AgentOrbProps): JSX.Element {
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [hoverReaction, setHoverReaction] = useState<OrbHoverMove | ''>('');
  const lastMoveRef = useRef<OrbHoverMove | null>(null);
  const elapsedSeconds = useElapsedSeconds(createdAt, phase === 'running');

  const triggerHoverReaction = useCallback(() => {
    const pool = ORB_HOVER_MOVES.filter((move) => move !== lastMoveRef.current);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    lastMoveRef.current = pick;
    setHoverReaction(pick);
  }, []);

  const accent = accentForTab(workspaceTabId);
  const orbStyle = {
    '--orb-accent': accent,
    '--orb-delay': `${orbPhaseDelaySeconds(taskId)}s`,
    borderRadius: 10,
  } as CSSProperties;

  const tileStyle: CSSProperties =
    phase === 'done'
      ? {
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 26,
          height: 26,
          borderRadius: 8,
          background: `color-mix(in srgb, ${colors.success} 14%, var(--ml-color-bg-surface))`,
          border: `1px solid color-mix(in srgb, ${colors.success} 34%, transparent)`,
          color: colors.success,
        }
      : phase === 'failed'
        ? {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 26,
            height: 26,
            borderRadius: 8,
            background: `color-mix(in srgb, ${colors.error} 12%, var(--ml-color-bg-surface))`,
            border: `1px solid color-mix(in srgb, ${colors.error} 38%, transparent)`,
            color: colors.error,
          }
        : {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 26,
            height: 26,
            borderRadius: 8,
            background:
              'color-mix(in srgb, var(--orb-accent, var(--ml-color-accent-gold)) 14%, var(--ml-color-bg-surface))',
            border:
              '1px solid color-mix(in srgb, var(--orb-accent, var(--ml-color-accent-gold)) 34%, transparent)',
            color: 'var(--orb-accent, var(--ml-color-accent-gold))',
          };

  const emotion: AgentKineticEmotion = kineticEmotion ?? (phase === 'running' ? 'excited' : 'idle');
  const buttonClasses = [
    styles.orbButton,
    phase === 'done' ? styles.done : '',
    phase === 'failed' ? styles.failed : '',
  ]
    .filter(Boolean)
    .join(' ');

  const label = `${workspaceLabelForTab(workspaceTabId)} task ${PHASE_COPY[phase]}: ${title}. Open in Tasks.`;
  const motion = phase === 'running' && !reducedMotion ? 'bounce' : 'static';
  const showCard = isHovered || isFocused;

  return (
    <button
      type="button"
      className={buttonClasses}
      style={orbStyle}
      aria-label={label}
      data-testid={`agent-orb-${taskId}`}
      data-orb-phase={phase}
      data-orb-motion={motion}
      data-orb-emotion={emotion}
      data-orb-hover-reaction={hoverReaction || undefined}
      onClick={() => onActivate(taskId)}
      onMouseEnter={() => {
        setIsHovered(true);
        triggerHoverReaction();
      }}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => {
        setIsFocused(true);
        triggerHoverReaction();
      }}
      onBlur={() => setIsFocused(false)}
    >
      <span style={tileStyle} aria-hidden="true">
        {phase === 'done' ? (
          <Check size={14} strokeWidth={2.5} data-testid="agent-icon-done" />
        ) : phase === 'failed' ? (
          <AlertCircle size={14} strokeWidth={2.4} data-testid="agent-icon-failed" />
        ) : (
          <Activity size={14} strokeWidth={2.3} data-testid="agent-icon-running" />
        )}
      </span>

      {showCard && (
        <div className={styles.hoverCard} role="tooltip" data-testid={`agent-orb-card-${taskId}`}>
          <div className={styles.hoverCardHeader}>
            <span
              className={styles.colorIndicator}
              style={{ borderRadius: 2, boxShadow: 'none' }}
            />
            <span className={styles.hoverCardTitle}>{title}</span>
          </div>
          {currentStep ? <div className={styles.hoverCardStep}>{currentStep}</div> : null}
          {createdAt ? (
            <div className={styles.hoverCardTimer}>
              <span className={styles.timerGlyph} aria-hidden="true">
                ⏱
              </span>
              <span>Active for {formatElapsedSeconds(elapsedSeconds)}</span>
            </div>
          ) : null}
        </div>
      )}
    </button>
  );
}
