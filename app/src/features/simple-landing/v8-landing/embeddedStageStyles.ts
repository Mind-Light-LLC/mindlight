import type { CSSProperties } from 'react';

export const STAGE_FRAME_STYLE: CSSProperties = {
  borderRadius: 26,
  background: '#14151b',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  boxShadow: '0 32px 84px rgba(9, 9, 11, 0.22)',
  padding: 10,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
};

export const STAGE_TOP_BAR_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '10px 14px',
  padding: '4px 8px',
};

export const STAGE_PLAY_BTN_STYLE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 7,
  minHeight: 36,
  padding: '0 13px',
  borderRadius: 999,
  border: '1px solid rgba(255, 255, 255, 0.16)',
  background: 'rgba(255, 255, 255, 0.08)',
  color: '#f8f7f4',
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

export const EMBEDDED_WORKSPACE_BASE_CSS = `
  [data-v8-shell="true"] [data-page="home"] header > div:first-child {
    border-left: 3.5px solid #d4af37 !important;
    padding-left: 14px !important;
  }
  [data-v8-shell="true"] [data-page="home"] header h1,
  [data-v8-shell="true"] [data-page="home"] header [role="heading"] {
    font-family: 'Fraunces', Georgia, serif !important;
    font-size: 1.85rem !important;
    font-weight: 700 !important;
    letter-spacing: -0.02em !important;
    text-transform: none !important;
    color: #161411 !important;
    line-height: 1.1 !important;
  }
`;

export const EMBEDDED_CLEAN_PREVIEW_CSS = `
  [data-preview-clean="true"] [data-testid="tab-refresh-btn"],
  [data-preview-clean="true"] [data-testid="grid-nav-settings"],
  [data-preview-clean="true"] button[aria-label="Settings"],
  [data-preview-clean="true"] button[title="Settings"] {
    display: none !important;
  }
  [data-preview-clean="true"] [data-testid="v8-donut"] {
    align-items: center;
    gap: 18px;
    min-height: 0;
    flex: 1;
    overflow: visible;
  }
  [data-preview-clean="true"] [data-testid="v8-donut"] > div:first-child,
  [data-preview-clean="true"] [data-testid="v8-donut"] svg {
    width: 152px !important;
    height: 152px !important;
    max-width: 152px !important;
    max-height: 152px !important;
    flex-shrink: 0;
  }
`;

export const EMBEDDED_SHELL_STYLE: CSSProperties = {
  position: 'relative',
  display: 'flex',
  height: '100%',
  overflow: 'hidden',
  borderRadius: 20,
  border: '1px solid rgba(24, 24, 27, 0.12)',
  background:
    'radial-gradient(900px 280px at 55% -70px, rgba(245, 214, 150, 0.5), transparent 72%), #faf6ea',
  transform: 'translateZ(0)',
  ['--ml-color-bg-app' as string]: '#faf6ea',
  ['--ml-color-surface-card' as string]: '#ffffff',
  ['--ml-color-surface-elevated' as string]: '#ffffff',
  ['--ml-color-text-primary' as string]: '#09090b',
  ['--ml-color-text-muted' as string]: '#52525b',
  ['--ml-color-border-subtle' as string]: 'rgba(24, 24, 27, 0.1)',
  ['--ml-color-border-strong' as string]: 'rgba(24, 24, 27, 0.2)',
  ['--ml-color-accent-gold' as string]: '#c59b27',
  ['--ml-color-accent-gold-soft' as string]: 'rgba(197, 155, 39, 0.15)',
  ['--ml-color-accent-gold-ink' as string]: '#ffffff',
  ['--ml-shadow-soft' as string]: '0 8px 22px rgba(9, 9, 11, 0.05)',
};

export const EMBEDDED_MAIN_SCROLL_STYLE: CSSProperties = {
  flex: 1,
  minWidth: 0,
  height: '100%',
  overflowY: 'auto',
  position: 'relative',
  paddingBottom: 116,
  background:
    'radial-gradient(900px 280px at 55% -70px, rgba(245, 214, 150, 0.5), transparent 72%), #faf6ea',
};

export const PHIL_LAYER_VARS: CSSProperties = {
  ['--isl-gold' as string]: '#c59b27',
  ['--isl-ink' as string]: '#09090b',
  ['--isl-muted' as string]: '#52525b',
  ['--isl-border' as string]: 'rgba(24, 24, 27, 0.12)',
  ['--isl-border-strong' as string]: 'rgba(24, 24, 27, 0.22)',
  ['--isl-bar-glass' as string]: 'rgba(255, 255, 255, 0.94)',
  ['--isl-shadow' as string]: '0 18px 50px rgba(9, 9, 11, 0.14)',
  ['--isl-control' as string]: 'rgba(24, 24, 27, 0.06)',
  ['--isl-control-hover' as string]: 'rgba(24, 24, 27, 0.11)',
  ['--isl-status-fill' as string]: 'rgba(24, 24, 27, 0.09)',
  ['--isl-status-ink' as string]: '#27272a',
  ['--isl-send-fill' as string]: '#18181b',
  ['--isl-send-ink' as string]: '#fafafa',
  ['--isl-hairline' as string]: 'rgba(24, 24, 27, 0.08)',
  ['--isl-plate' as string]: '#ffffff',
};

export const FLOATING_INSPECT_CARD_STYLE: CSSProperties = {
  position: 'absolute',
  right: 20,
  top: 76,
  zIndex: 45,
  width: 'min(336px, calc(100% - 40px))',
  borderRadius: 18,
  background: 'rgba(255, 255, 255, 0.98)',
  border: '1px solid rgba(24, 24, 27, 0.14)',
  boxShadow: '0 22px 48px rgba(9, 9, 11, 0.16)',
  padding: '13px 15px',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  color: '#09090b',
};

export const PHIL_REPLY_BUBBLE_STYLE: CSSProperties = {
  position: 'absolute',
  bottom: 92,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 92,
  width: 'min(620px, calc(100% - 32px))',
  borderRadius: 18,
  background: '#ffffff',
  border: '1px solid rgba(24, 24, 27, 0.14)',
  boxShadow: '0 18px 42px rgba(9, 9, 11, 0.15)',
  padding: '11px 14px',
  fontSize: 12.5,
  color: '#18181b',
};

export const EMBEDDED_INFO_MODALS: Record<
  'memory' | 'settings' | 'new-workspace',
  { title: string; rows: [string, string][] }
> = {
  memory: {
    title: 'Memory and files · Oak Street Community Center',
    rows: [
      ['EIN & California Standing', '95-4812044 · Active 501(c)(3) · California AB 488 Current'],
      ['FY2025_Form_990_Signed.pdf', 'Indexed · 19 grant citations'],
      ['Award_Agreement_MLF_2026_014.pdf', 'Clause §3 caps admin allocation at 12%'],
      ['Weekly_Pantry_SignIn.xlsx', '142 households/wk · 95% of Q3 goal'],
    ],
  },
  settings: {
    title: 'Governance & tool connections · Oak Street Community Center',
    rows: [
      ['External Submissions & Bills', 'Approve tier · Executive Director or Treasurer'],
      ['Confidential Case & Student Names', 'Restricted to caseworkers and program staff'],
      ['Connected Stack', 'Plaid, QuickBooks, Givebutter, Submittable, Eventbrite, Drive'],
    ],
  },
  'new-workspace': {
    title: 'Add a workspace room',
    rows: [
      ['Composable V8 Cards', 'Pick tools, Phil tasks, or shareable kits'],
      ['Role-Gated Record', 'Every view reads the same governed record'],
      ['Human Sign-Off', 'Nothing executes externally without approval'],
    ],
  },
};

export const DEMO_CURSOR_BADGE_STYLE: CSSProperties = {
  marginTop: 15,
  padding: '3px 9px',
  borderRadius: 999,
  background: '#18181b',
  color: '#f8f7f4',
  fontSize: 10.5,
  fontWeight: 700,
  whiteSpace: 'nowrap',
  boxShadow: '0 8px 18px rgba(9, 9, 11, 0.24)',
};
