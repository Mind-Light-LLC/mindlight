/**
 * Theme-contract style definitions and desktop Phil-sheet layout coordination
 * for the Workspace Side Portal. Uses semantic `--ml-color-*` tokens so both
 * Morning and Evening scenes inherit verified contrast without custom hex fills.
 * Breakpoints follow src/styles/breakpoints.ts (1024 / 1023 / 639).
 */
import type React from 'react';
import { useEffect, useState } from 'react';

export function useCompactSidePortalViewport(): { isCompact: boolean; isPhone: boolean } {
  const read = () => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return { isCompact: false, isPhone: false };
    }
    return {
      isCompact: window.matchMedia('(max-width: 1023px)').matches,
      isPhone: window.matchMedia('(max-width: 639px)').matches,
    };
  };

  const [viewport, setViewport] = useState(read);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mqCompact = window.matchMedia('(max-width: 1023px)');
    const mqPhone = window.matchMedia('(max-width: 639px)');
    const onChange = () => setViewport(read());
    mqCompact.addEventListener?.('change', onChange);
    mqPhone.addEventListener?.('change', onChange);
    return () => {
      mqCompact.removeEventListener?.('change', onChange);
      mqPhone.removeEventListener?.('change', onChange);
    };
  }, []);

  return viewport;
}

export function syncPhilSheetWithSidePortal(widthPx: number, isCompact: boolean): void {
  if (typeof document === 'undefined') return;
  const sheet = document.querySelector<HTMLElement>('[data-testid="phil-island-sheet"]');
  const scrim = document.querySelector<HTMLElement>('button[aria-label="Close Phil"]');
  const bar = document.querySelector<HTMLElement>('[data-testid="phil-island-bar"]');
  const activeDesktop = widthPx > 0 && !isCompact;

  if (sheet) {
    if (activeDesktop) {
      sheet.style.left = `calc(50vw - ${widthPx / 2}px)`;
      sheet.style.width = '780px';
      sheet.style.maxWidth = `calc(100vw - ${widthPx + 40}px)`;
      sheet.style.height = '780px';
      sheet.style.maxHeight = 'calc(100vh - 44px)';
    } else {
      sheet.style.removeProperty('left');
      sheet.style.removeProperty('width');
      sheet.style.removeProperty('max-width');
      sheet.style.removeProperty('height');
      sheet.style.removeProperty('max-height');
    }
  }

  if (scrim) {
    if (activeDesktop) scrim.style.right = `${widthPx}px`;
    else scrim.style.removeProperty('right');
  }

  if (bar) {
    const barButtons = bar.querySelectorAll<HTMLElement>(
      '[data-testid="phil-island-add-file"], [data-testid="phil-island-capsule"][data-kind="idle"], [data-testid="phil-island-voice"], [data-testid="phil-island-send"]',
    );
    const barFields = bar.querySelectorAll<HTMLElement>(
      '[data-testid="phil-island-field"], [data-testid="phil-island-listening"]',
    );
    if (activeDesktop) {
      bar.style.left = `calc(50% + 100px - ${widthPx / 2}px)`;
      bar.style.width = '420px';
      bar.style.maxWidth = `calc(100vw - ${widthPx + 248}px)`;
      bar.style.minHeight = '46px';
      bar.style.bottom = '14px';
      bar.style.padding = '5px 6px';
      bar.style.borderRadius = '23px';
      for (const btn of barButtons) {
        btn.style.width = '34px';
        btn.style.height = '34px';
        btn.style.flex = '0 0 34px';
      }
      for (const fld of barFields) {
        fld.style.minHeight = '34px';
        fld.style.padding = '6px 4px';
        fld.style.fontSize = '14.5px';
        fld.style.lineHeight = '20px';
      }
    } else {
      for (const prop of [
        'left',
        'width',
        'max-width',
        'min-height',
        'bottom',
        'padding',
        'border-radius',
      ]) {
        bar.style.removeProperty(prop);
      }
      for (const btn of barButtons) {
        for (const prop of ['width', 'height', 'flex']) btn.style.removeProperty(prop);
      }
      for (const fld of barFields) {
        for (const prop of ['min-height', 'padding', 'font-size', 'line-height']) {
          fld.style.removeProperty(prop);
        }
      }
    }
  }
}

export const SIDE_PORTAL_STANDARD_WIDTH = 540;
export const SIDE_PORTAL_WIDE_WIDTH = 760;

export function useSidePortalLayoutSync(open: boolean, wide: boolean, isCompact: boolean): void {
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const root = document.documentElement;
    const widthPx = open ? (wide ? SIDE_PORTAL_WIDE_WIDTH : SIDE_PORTAL_STANDARD_WIDTH) : 0;
    root.style.setProperty('--ml-side-portal-width', `${widthPx}px`);
    if (open) root.setAttribute('data-side-portal-open', wide ? 'wide' : 'standard');
    else root.removeAttribute('data-side-portal-open');

    const apply = () => syncPhilSheetWithSidePortal(widthPx, isCompact);
    apply();

    let observer: MutationObserver | null = null;
    if (open && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(apply);
      observer.observe(document.body, { childList: true });
    }

    return () => {
      observer?.disconnect();
      root.style.removeProperty('--ml-side-portal-width');
      root.removeAttribute('data-side-portal-open');
      syncPhilSheetWithSidePortal(0, false);
    };
  }, [open, wide, isCompact]);
}

export function buildPortalColumnStyle(
  wide: boolean,
  isCompact: boolean,
  isPhone: boolean,
): React.CSSProperties {
  const targetWidth = wide ? `${SIDE_PORTAL_WIDE_WIDTH}px` : `${SIDE_PORTAL_STANDARD_WIDTH}px`;
  if (isCompact) {
    return {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      width: isPhone ? '100%' : 'min(560px, 100%)',
      zIndex: 96,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      background: 'var(--ml-color-bg-elevated)',
      color: 'var(--ml-color-text-primary)',
      borderLeft: '1px solid var(--ml-color-border-subtle)',
      fontFamily: '"Manrope", sans-serif',
    };
  }
  return {
    order: 10,
    flex: `0 0 ${targetWidth}`,
    width: targetWidth,
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    position: 'relative',
    zIndex: 32,
    background: 'var(--ml-color-bg-elevated)',
    color: 'var(--ml-color-text-primary)',
    borderLeft: '1px solid var(--ml-color-border-subtle)',
    boxShadow: '-10px 0 28px rgba(15, 14, 11, 0.08)',
    fontFamily: '"Manrope", sans-serif',
    transition:
      'flex-basis 0.32s cubic-bezier(0.22, 1, 0.36, 1), width 0.32s cubic-bezier(0.22, 1, 0.36, 1), transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease',
  };
}

export const sidePortalStyles = {
  tabCloseButton: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '18px',
    height: '18px',
    marginLeft: '2px',
    borderRadius: '5px',
    border: 0,
    background: 'transparent',
    color: 'var(--ml-color-text-muted)',
    cursor: 'pointer',
    padding: 0,
  } satisfies React.CSSProperties,
  tabHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    padding: '10px 12px',
    background: 'var(--ml-color-bg-surface)',
    borderBottom: '1px solid var(--ml-color-border-subtle)',
  } satisfies React.CSSProperties,
  tabList: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    overflowX: 'auto',
    minWidth: 0,
    flex: 1,
  } satisfies React.CSSProperties,
  tabButton: (active: boolean): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    minHeight: '32px',
    padding: '5px 10px',
    borderRadius: '9px',
    border: active ? '1px solid var(--ml-color-border-subtle)' : '1px solid transparent',
    background: active ? 'var(--ml-color-bg-elevated)' : 'transparent',
    color: active ? 'var(--ml-color-text-primary)' : 'var(--ml-color-text-muted)',
    fontSize: '12px',
    fontWeight: active ? 700 : 600,
    whiteSpace: 'nowrap',
    cursor: 'pointer',
  }),
  chromeControls: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    flexShrink: 0,
  } satisfies React.CSSProperties,
  iconButton: {
    width: '32px',
    height: '32px',
    borderRadius: '9px',
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-bg-elevated)',
    color: 'var(--ml-color-text-primary)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  } satisfies React.CSSProperties,
  portalBody: {
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
  } satisfies React.CSSProperties,
  omniForm: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 12px',
    borderRadius: '999px',
    border: '2px solid var(--ml-workspace-accent, var(--ml-color-accent-gold))',
    background: 'var(--ml-color-bg-surface)',
  } satisfies React.CSSProperties,
  omniInput: {
    flex: 1,
    minWidth: 0,
    border: 0,
    outline: 'none',
    background: 'transparent',
    color: 'var(--ml-color-text-primary)',
    fontSize: '12.5px',
  } satisfies React.CSSProperties,
  sectionCard: {
    borderRadius: '14px',
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-bg-surface)',
    padding: '12px 14px',
    color: 'var(--ml-color-text-primary)',
  } satisfies React.CSSProperties,
  wellBox: {
    borderRadius: '14px',
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-bg-app)',
    padding: '12px 14px',
    color: 'var(--ml-color-text-primary)',
  } satisfies React.CSSProperties,
  primaryActionBtn: {
    width: '100%',
    minHeight: '38px',
    padding: '8px 14px',
    borderRadius: '11px',
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-bg-elevated)',
    color: 'var(--ml-color-text-primary)',
    fontSize: '12.5px',
    fontWeight: 700,
    cursor: 'pointer',
  } satisfies React.CSSProperties,
};
