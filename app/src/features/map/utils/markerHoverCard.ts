/**
 * Singleton hover info card for discovery map pins.
 *
 * Markers are imperative DOM (not React), so the card is one shared element
 * managed alongside them: `bindMarker()` attaches hover/focus listeners to each
 * pin and the controller re-anchors the single card over whichever pin is
 * active. Timings are forgiving on purpose — a short enter delay keeps cursor
 * sweeps from flashing cards, and a leave grace period bridges the gap between
 * the coin and the card so moving onto the card does not dismiss it.
 *
 * Clicking the card body selects the org (same as clicking the coin — opens the
 * profile sheet); the CTA navigates to the org's full public page.
 */
import { isVerifiedNonprofitStatus } from '@config/verifiedStatuses';
import type { DiscoveryNonprofit } from '../types';
import { getDiscoveryCategoryColor } from './categoryCatalog';
import { resolveDiscoveryCategoryId } from './discoveryFilters';

/** Enter dwell — long enough that sweeping the cursor across pins stays quiet. */
export const MARKER_HOVER_CARD_ENTER_DELAY_MS = 100;
/** Leave grace — bridges the travel gap from the coin to the card and back. */
export const MARKER_HOVER_CARD_GRACE_MS = 320;

const CARD_GAP_PX = 18;
const CARD_EDGE_MARGIN_PX = 8;

/** Static markup only — never interpolate org data into this string. */
const VERIFIED_CHECK_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

export interface MarkerHoverCardViewModel {
  name: string;
  category: string;
  place: string | null;
  verified: boolean;
  categoryColor: string;
}

/** Data-light card model — everything comes off the DiscoveryNonprofit itself. */
export function buildMarkerHoverCardViewModel(
  nonprofit: DiscoveryNonprofit,
): MarkerHoverCardViewModel {
  const cityState = [nonprofit.city, nonprofit.state]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(', ');
  return {
    name: (nonprofit.name ?? '').trim(),
    category: resolveDiscoveryCategoryId(nonprofit),
    place: cityState || (nonprofit.location ?? '').trim() || null,
    verified: isVerifiedNonprofitStatus(nonprofit.verification_status),
    categoryColor: getDiscoveryCategoryColor(nonprofit.category),
  };
}

export interface MarkerHoverCardLabels {
  verified: string;
  clickToView: string;
}

export interface MarkerHoverCardStyles {
  card: string;
  visible: string;
  name: string;
  metaRow: string;
  category: string;
  place: string;
  verified: string;
  cta: string;
}

export interface MarkerHoverCardOptions {
  getContainer: () => HTMLElement | null;
  /** Resolved at show time so the card always renders the active locale. */
  getLabels: () => MarkerHoverCardLabels;
  styles: MarkerHoverCardStyles;
  onSelect: (id: string) => void;
  onOpenFullPage: (nonprofit: DiscoveryNonprofit) => void;
}

export interface MarkerHoverCardController {
  bindMarker(markerEl: HTMLElement, nonprofit: DiscoveryNonprofit): void;
  notifyMarkerRemoved(nonprofitId: string): void;
  hideNow(): void;
  destroy(): void;
}

export function createMarkerHoverCardController(
  options: MarkerHoverCardOptions,
): MarkerHoverCardController {
  let cardEl: HTMLDivElement | null = null;
  let active: { nonprofit: DiscoveryNonprofit; anchorEl: HTMLElement } | null = null;
  let showTimer: ReturnType<typeof setTimeout> | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingId: string | null = null;
  let rafId = 0;

  const clearShowTimer = () => {
    if (showTimer) {
      clearTimeout(showTimer);
      showTimer = null;
    }
    pendingId = null;
  };
  const clearHideTimer = () => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  };

  function ensureCard(container: HTMLElement): HTMLDivElement {
    if (cardEl && cardEl.parentElement === container) return cardEl;
    cardEl?.remove();
    const el = document.createElement('div');
    // Shared glass surface (never a parallel token set) + module layout class.
    el.className = `discoveryGlassPanel ${options.styles.card}`;
    el.addEventListener('mouseenter', clearHideTimer);
    el.addEventListener('mouseleave', scheduleHide);
    el.addEventListener('click', () => {
      const id = active?.nonprofit.id;
      hideNow();
      if (id) options.onSelect(id);
    });
    container.appendChild(el);
    cardEl = el;
    return el;
  }

  function renderContent(el: HTMLDivElement, nonprofit: DiscoveryNonprofit): void {
    const vm = buildMarkerHoverCardViewModel(nonprofit);
    const labels = options.getLabels();
    el.replaceChildren();
    el.style.setProperty('--marker-hover-cat', vm.categoryColor);

    const name = document.createElement('div');
    name.className = options.styles.name;
    name.textContent = vm.name;
    el.appendChild(name);

    const meta = document.createElement('div');
    meta.className = options.styles.metaRow;
    const category = document.createElement('span');
    category.className = options.styles.category;
    category.textContent = vm.category;
    meta.appendChild(category);
    if (vm.place) {
      const place = document.createElement('span');
      place.className = options.styles.place;
      place.textContent = vm.place;
      meta.appendChild(place);
    }
    if (vm.verified) {
      const verified = document.createElement('span');
      verified.className = options.styles.verified;
      verified.innerHTML = VERIFIED_CHECK_SVG;
      verified.appendChild(document.createTextNode(labels.verified));
      meta.appendChild(verified);
    }
    el.appendChild(meta);

    const cta = document.createElement('button');
    cta.type = 'button';
    cta.className = options.styles.cta;
    cta.textContent = labels.clickToView;
    cta.addEventListener('click', (event) => {
      event.stopPropagation();
      const target = active?.nonprofit ?? nonprofit;
      hideNow();
      options.onOpenFullPage(target);
    });
    el.appendChild(cta);
  }

  function reposition(): void {
    if (!cardEl || !active) return;
    const container = options.getContainer();
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const anchorRect = active.anchorEl.getBoundingClientRect();
    const centerX = anchorRect.left + anchorRect.width / 2 - containerRect.left;
    const half = cardEl.offsetWidth / 2;
    const maxCenter = Math.max(
      half + CARD_EDGE_MARGIN_PX,
      containerRect.width - half - CARD_EDGE_MARGIN_PX,
    );
    const clampedCenter = Math.min(Math.max(centerX, half + CARD_EDGE_MARGIN_PX), maxCenter);
    const aboveTop = anchorRect.top - containerRect.top - CARD_GAP_PX - cardEl.offsetHeight;
    const top =
      aboveTop >= CARD_EDGE_MARGIN_PX
        ? aboveTop
        : anchorRect.bottom - containerRect.top + CARD_GAP_PX;
    cardEl.style.left = `${Math.round(clampedCenter - half)}px`;
    cardEl.style.top = `${Math.round(top)}px`;
  }

  function stopTracking(): void {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  /** Keeps the card glued to its pin through pans, zooms and collision slides. */
  function track(): void {
    stopTracking();
    if (typeof requestAnimationFrame !== 'function') return;
    const tick = () => {
      reposition();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function show(nonprofit: DiscoveryNonprofit, markerEl: HTMLElement): void {
    const container = options.getContainer();
    if (!container) return;
    // Anchor on the un-scaled collision wrapper so the hover scale on the pin
    // never shifts the card while the cursor travels toward it.
    const anchorEl = (markerEl.parentElement ?? markerEl) as HTMLElement;
    active = { nonprofit, anchorEl };
    const el = ensureCard(container);
    renderContent(el, nonprofit);
    reposition();
    el.classList.add(options.styles.visible);
    track();
  }

  function hideNow(): void {
    clearShowTimer();
    clearHideTimer();
    stopTracking();
    active = null;
    cardEl?.classList.remove(options.styles.visible);
  }

  function scheduleHide(): void {
    clearShowTimer();
    clearHideTimer();
    hideTimer = setTimeout(() => {
      hideTimer = null;
      hideNow();
    }, MARKER_HOVER_CARD_GRACE_MS);
  }

  function requestShow(nonprofit: DiscoveryNonprofit, markerEl: HTMLElement): void {
    clearHideTimer();
    if (active && active.nonprofit.id === nonprofit.id) return;
    clearShowTimer();
    pendingId = nonprofit.id;
    showTimer = setTimeout(() => {
      showTimer = null;
      pendingId = null;
      show(nonprofit, markerEl);
    }, MARKER_HOVER_CARD_ENTER_DELAY_MS);
  }

  /** True for keyboard focus; mouse clicks focus the button without :focus-visible. */
  function isKeyboardFocus(el: HTMLElement): boolean {
    try {
      return el.matches(':focus-visible');
    } catch {
      return true;
    }
  }

  return {
    bindMarker(markerEl, nonprofit) {
      markerEl.addEventListener('mouseenter', () => requestShow(nonprofit, markerEl));
      markerEl.addEventListener('mouseleave', scheduleHide);
      markerEl.addEventListener('focus', () => {
        if (!isKeyboardFocus(markerEl)) return;
        clearShowTimer();
        clearHideTimer();
        show(nonprofit, markerEl);
      });
      markerEl.addEventListener('blur', scheduleHide);
      // The pin click opens the profile sheet; the card must not linger over it.
      markerEl.addEventListener('click', hideNow);
    },
    notifyMarkerRemoved(nonprofitId) {
      if (pendingId === nonprofitId) clearShowTimer();
      if (active?.nonprofit.id === nonprofitId) hideNow();
    },
    hideNow,
    destroy() {
      hideNow();
      cardEl?.remove();
      cardEl = null;
    },
  };
}
