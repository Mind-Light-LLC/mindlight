/**
 * Finder token bindings.
 *
 * The same CSS variables the knowledge hub uses, read locally rather than
 * imported across the feature boundary. The theme contract already scopes these
 * for `[data-files-modal]`, so day and night follow the window's own toggle.
 */
export const FT = {
  bgSurface: 'var(--ml-color-bg-surface, #f6f5f1)',
  card: 'var(--ml-hub-card, #ffffff)',
  ink: 'var(--ml-color-text-primary, #1a1a17)',
  muted: 'var(--ml-color-text-muted, #6b6a64)',
  borderSubtle: 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))',
  borderStrong: 'var(--ml-color-border-strong, rgba(26, 26, 23, 0.14))',
  gold: 'var(--ml-color-accent-gold, #8b6c2f)',
  goldSoft: 'var(--ml-hub-gold-soft, rgba(212, 175, 55, 0.12))',
} as const;
