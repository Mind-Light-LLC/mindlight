import React from 'react';

export const GWS_UI = {
  ink: 'var(--ml-color-text-primary, #1a1a17)',
  muted: 'var(--ml-color-text-muted, #6b6a64)',
  border: 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.1))',
  borderStrong: 'var(--ml-color-border-strong, rgba(26, 26, 23, 0.18))',
  surface: 'var(--ml-elev-1, #f7f6f2)',
  card: 'var(--ml-hub-card, #ffffff)',
  gold: 'var(--ml-color-accent-gold, #8b6c2f)',
  goldSoft: 'var(--ml-hub-gold-soft, rgba(212, 175, 55, 0.12))',
} as const;

export const gwsBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.35rem',
  padding: '0.38rem 0.72rem',
  borderRadius: 999,
  border: `1px solid ${GWS_UI.borderStrong}`,
  background: GWS_UI.card,
  color: GWS_UI.ink,
  fontSize: '0.75rem',
  fontWeight: 600,
  cursor: 'pointer',
  textDecoration: 'none',
};

export const gwsPrimaryBtnStyle: React.CSSProperties = {
  ...gwsBtnStyle,
  border: `1px solid ${GWS_UI.gold}`,
  background: GWS_UI.goldSoft,
  color: GWS_UI.gold,
  fontWeight: 700,
};

export const gwsCardRowStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: '0.65rem',
  padding: '0.7rem 0.85rem',
  borderRadius: 10,
  border: `1px solid ${GWS_UI.border}`,
  background: GWS_UI.card,
};

export const gwsPreviewBoxStyle: React.CSSProperties = {
  padding: '0.8rem 0.95rem',
  borderRadius: 10,
  border: `1px solid ${GWS_UI.borderStrong}`,
  background: GWS_UI.surface,
  maxHeight: '14rem',
  overflow: 'auto',
  fontSize: '0.78rem',
};

export const gwsAlertStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  padding: '0.65rem 0.85rem',
  borderRadius: 10,
  background: 'color-mix(in srgb, var(--ml-color-danger, #b42318) 10%, transparent)',
  color: 'var(--ml-color-danger, #b42318)',
  fontSize: '0.8rem',
};

export const gwsAuthBoxStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.75rem',
  padding: '1.1rem',
  borderRadius: 12,
  border: `1px solid ${GWS_UI.border}`,
  background: GWS_UI.surface,
};

export const gwsConnectedBarStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.6rem',
  padding: '0.65rem 0.85rem',
  borderRadius: 10,
  border: `1px solid ${GWS_UI.border}`,
  background: GWS_UI.surface,
};

export const gwsStatusBannerStyle: React.CSSProperties = {
  padding: '0.6rem 0.85rem',
  borderRadius: 10,
  border: `1px solid ${GWS_UI.gold}`,
  background: GWS_UI.goldSoft,
  fontSize: '0.8rem',
  fontWeight: 600,
  color: GWS_UI.ink,
};

export const gwsSyncedCardStyle: React.CSSProperties = {
  padding: '1rem 1.15rem',
  borderRadius: 10,
  border: `1px solid ${GWS_UI.border}`,
  background: GWS_UI.card,
};
