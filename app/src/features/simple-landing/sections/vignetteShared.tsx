/**
 * Shared visual language for the landing workflow vignettes.
 *
 * The vignettes are miniature, code-drawn recreations of real product
 * surfaces (warm paper, ink, per-workspace accents) so the landing can show
 * the machine working without shipping video/GIF assets — crisp at any DPI,
 * a few KB instead of megabytes, and theme-true.
 *
 * Accent hexes mirror the real workspace token sources so the preview is
 * honest to the product:
 *   grants purple   #9B59B6  (grants/workspace-v2/grantWorkspaceTokens.GRANTS_ACCENT)
 *   programs emerald #059669 (programs/ProgramWorkspace hero accentGlass)
 *   financials green #22c55e (styles/tokens colors.financialManagementAccent)
 */
import React from 'react';

export const VIG = {
  serif: '"Fraunces", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif',
  sans: '"Manrope", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  ink: '#1a1a17',
  muted: '#6b6a64',
  faint: '#98948a',
  card: '#ffffff',
  surface: '#f6f5f1',
  border: 'rgba(26, 26, 23, 0.08)',
  borderStrong: 'rgba(26, 26, 23, 0.14)',
  /** Deep gold that stays legible on paper (the hero gradient gold is for dark skies). */
  goldDeep: '#9a7b18',
  /** Bright gold for dark bands (matches the hero's aurora-gold family). */
  gold: '#D4AF37',
  /** Night band base + inks, echoing the hero's night sky. */
  night: '#0E1720',
  nightRaised: '#141F2B',
  paperInk: '#F6F1E4',
  paperMuted: 'rgba(246, 241, 228, 0.62)',
  nightHairline: 'rgba(246, 241, 228, 0.14)',
  accents: {
    grants: '#9B59B6',
    programs: '#059669',
    financials: '#22c55e',
  },
} as const;

/** One workflow vignette: caption copy + its looping animated stage. */
export interface VignetteSpec {
  key: 'grants' | 'programs' | 'financials';
  /** Workspace accent (mirrors the real workspace token). */
  accent: string;
  /** Chip above the title, e.g. "Grants". */
  label: string;
  title: string;
  line: string;
  /** Looping animated stage (the mini product window's content). */
  Stage: React.ComponentType;
  /** Keyframes + timeline CSS for the stage (injected once by the section). */
  css: string;
}

/** Low-alpha tint of a hex accent, for chips and pills (mirrors goldSoft's recipe). */
export function tint(hex: string, alpha: number): string {
  const body = hex.replace('#', '');
  const v = Number.parseInt(body, 16);
  return `rgba(${(v >> 16) & 0xff}, ${(v >> 8) & 0xff}, ${v & 0xff}, ${alpha})`;
}

interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  sub?: string;
  /** Dark band variant (paper ink on night). */
  night?: boolean;
  align?: 'left' | 'center';
}

/** The below-fold section header idiom: gold eyebrow, serif title, muted sub. */
export function SectionHeader({
  eyebrow,
  title,
  sub,
  night = false,
  align = 'left',
}: SectionHeaderProps): JSX.Element {
  return (
    <header style={{ maxWidth: 640, textAlign: align, margin: align === 'center' ? '0 auto' : 0 }}>
      <p
        style={{
          margin: '0 0 0.55rem',
          fontSize: 11.5,
          fontWeight: 800,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: night ? VIG.gold : VIG.goldDeep,
        }}
      >
        {eyebrow}
      </p>
      <h2
        style={{
          margin: '0 0 0.7rem',
          fontFamily: VIG.serif,
          fontSize: 'clamp(1.7rem, 3.2vw, 2.3rem)',
          fontWeight: 500,
          letterSpacing: '-0.015em',
          color: night ? VIG.paperInk : VIG.ink,
        }}
      >
        {title}
      </h2>
      {sub ? (
        <p
          style={{
            margin: 0,
            fontSize: 15,
            lineHeight: 1.6,
            color: night ? VIG.paperMuted : VIG.muted,
            fontWeight: 500,
          }}
        >
          {sub}
        </p>
      ) : null}
    </header>
  );
}

/** Shared shell: consistent horizontal padding + max-width column for sections. */
export function SectionShell({
  id,
  night = false,
  children,
  playRef,
  play,
}: {
  id: string;
  night?: boolean;
  children: React.ReactNode;
  playRef?: React.MutableRefObject<HTMLElement | null>;
  play?: '0' | '1';
}): JSX.Element {
  return (
    <section
      id={id}
      ref={playRef as React.RefObject<HTMLElement>}
      data-play={play}
      style={{
        position: 'relative',
        zIndex: 1,
        width: '100%',
        padding: 'clamp(3.5rem, 8vh, 6rem) 1.25rem clamp(3.75rem, 8vh, 6rem)',
        display: 'flex',
        justifyContent: 'center',
        fontFamily: VIG.sans,
        background: night ? VIG.night : 'transparent',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 1120,
          display: 'flex',
          flexDirection: 'column',
          gap: 'clamp(1.8rem, 4vh, 2.6rem)',
        }}
      >
        {children}
      </div>
    </section>
  );
}

interface StagePillProps {
  color: string;
  className?: string;
  children: React.ReactNode;
}

/** A small status pill in the product's chip idiom (tinted bg, colored text). */
export function StagePill({ color, className, children }: StagePillProps): JSX.Element {
  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '3px 8px',
        borderRadius: 999,
        fontSize: 10.5,
        fontWeight: 700,
        letterSpacing: '0.01em',
        color,
        background: tint(color, 0.1),
        border: `1px solid ${tint(color, 0.22)}`,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </span>
  );
}
