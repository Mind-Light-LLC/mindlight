/** Size and variant tables for the `Modal` primitive. */

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'wide' | '2xl' | 'full';
export type ModalVariant = 'default' | 'dark' | 'glass' | 'giving';

export const SIZE_MAX_WIDTH: Record<ModalSize, string> = {
  sm: '400px',
  md: '560px',
  lg: '720px',
  xl: '960px',
  /** Reading-sheet scale: the public nonprofit profile and its peers. */
  wide: 'min(1100px, 96vw)',
  // Workspace-window scale: full width bar a 16px gutter each side. Uncapped
  // in practice; the 2600px ceiling only bites on an ultrawide.
  '2xl': 'min(2600px, calc(100vw - 32px))',
  full: 'calc(100vw - 32px)',
};

export interface VariantPalette {
  background: string;
  color: string;
  border: string;
  backdrop: string;
}

export const VARIANTS: Record<ModalVariant, VariantPalette> = {
  default: {
    background: 'var(--ml-color-surface-card, var(--ml-color-bg-app))',
    color: 'var(--ml-color-text-primary)',
    border: '1px solid var(--ml-color-border-subtle, transparent)',
    backdrop: 'var(--ml-color-scrim, rgba(0,0,0,0.72))',
  },
  dark: {
    background: '#12121A',
    color: '#F5F5F7',
    border: '1px solid rgba(255,255,255,0.08)',
    backdrop: 'rgba(0,0,0,0.82)',
  },
  glass: {
    background: 'linear-gradient(180deg, rgba(26, 26, 32, 0.88) 0%, rgba(12, 12, 18, 0.82) 100%)',
    color: '#F5EFE0',
    border: '1px solid rgba(255,255,255,0.12)',
    backdrop: 'rgba(0,0,0,0.75)',
  },
  // The public giving surface: near-black with a gold hairline, matching the
  // donation panel that shipped before it adopted the primitive.
  giving: {
    background: '#0a0808',
    color: '#F5EFE0',
    border: '1px solid rgba(212, 175, 55, 0.3)',
    backdrop: 'rgba(0,0,0,0.8)',
  },
};

/**
 * The gutter is what actually caps a modal's width: `width: 100%` resolves
 * against this content box, so a maxWidth wider than `100vw - 2 * padding`
 * can never be reached. Workspace-scale windows get a thin gutter.
 */
export function gutterFor(size: ModalSize): string {
  return size === '2xl' || size === 'full' ? '1rem' : '2rem';
}
