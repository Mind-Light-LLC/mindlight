// dialog-contract: exempt -- event-delegating host for non-modal cursor context menu; selector only skips right-click inside open modals
/**
 * Platform right-click context menu host for workspace grid cards (`article[data-page]`).
 * Delegates right-click and keyboard context-menu events over the workspace scroller so
 * every card page (Home, Finances, Grants, Donors, Programs, Custom Workspaces, Events,
 * Campaigns, Compliance) offers Open, Ask Phil, Resize, Arrange, and Remove without
 * coupling to individual card implementations.
 */
import { useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { ArrowUpRight, LayoutGrid, Maximize2, Minus, Sparkles } from 'lucide-react';
import { ContextMenu, type ContextMenuEntry } from './ContextMenu';

const INTERACTIVE_EDIT_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [role="dialog"]';

export interface CardContextState {
  title: string;
  cardEl: HTMLElement;
  x: number;
  y: number;
}

const PHIL_HANDOFF_KEY = 'mindlight_phil_handoff';

function resolveCardKey(cardEl: HTMLElement): string {
  return (
    cardEl.querySelector<HTMLElement>('[data-opens]')?.getAttribute('data-opens') ||
    cardEl.querySelector<HTMLElement>('[data-handle]')?.getAttribute('data-handle') ||
    ''
  );
}

function resolveLiveCard(cardEl: HTMLElement, cardKey: string): HTMLElement {
  if (cardEl.isConnected) return cardEl;
  if (!cardKey || typeof document === 'undefined') return cardEl;
  const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(cardKey) : cardKey;
  const anchor = document.querySelector<HTMLElement>(
    `[data-handle="${escaped}"], [data-opens="${escaped}"]`,
  );
  return anchor?.closest<HTMLElement>('article[data-page]') ?? cardEl;
}

function runInArrangeMode(
  cardEl: HTMLElement,
  cardKey: string,
  action: (card: HTMLElement) => void,
  keepArranging = false,
) {
  const arrangeBtn = document.querySelector<HTMLButtonElement>('[data-testid="grid-arrange"]');
  const wasArranging = arrangeBtn?.getAttribute('aria-pressed') === 'true';
  if (!wasArranging && arrangeBtn) {
    arrangeBtn.click();
  }
  window.setTimeout(() => {
    const liveCard = resolveLiveCard(cardEl, cardKey);
    action(liveCard);
    if (!wasArranging && !keepArranging) {
      window.setTimeout(() => {
        const doneBtn = document.querySelector<HTMLButtonElement>('[data-testid="grid-arrange"]');
        if (doneBtn?.getAttribute('aria-pressed') === 'true') {
          doneBtn.click();
        }
      }, 0);
    }
  }, 0);
}

export function V8CardContextMenuOverlay({
  menu,
  onClose,
}: {
  menu: CardContextState | null;
  onClose: () => void;
}) {
  const entries: ContextMenuEntry[] = [];
  if (menu) {
    const cardKey = resolveCardKey(menu.cardEl);
    const openBtn = menu.cardEl.querySelector<HTMLButtonElement>('button[data-opens]');
    const cornerBtn = menu.cardEl.querySelector<HTMLButtonElement>(
      'button[aria-label^="Change the size of"]',
    );
    const arrangeBtn =
      typeof document !== 'undefined'
        ? document.querySelector<HTMLButtonElement>('[data-testid="grid-arrange"]')
        : null;
    const isArranging = arrangeBtn?.getAttribute('aria-pressed') === 'true';

    entries.push(
      {
        kind: 'action',
        id: 'open-card',
        label: `Open ${menu.title}`,
        icon: <ArrowUpRight size={14} />,
        disabled: !openBtn && !isArranging,
        testId: 'card-ctx-open',
        onSelect: () => {
          if (isArranging && arrangeBtn) {
            arrangeBtn.click();
            window.setTimeout(() => {
              const live = resolveLiveCard(menu.cardEl, cardKey);
              const btn = live.querySelector<HTMLButtonElement>('button[data-opens]');
              btn?.focus();
              btn?.click();
            }, 0);
            return;
          }
          openBtn?.focus();
          openBtn?.click();
        },
      },
      {
        kind: 'action',
        id: 'ask-phil',
        label: `Ask Phil about ${menu.title}`,
        icon: <Sparkles size={14} />,
        testId: 'card-ctx-ask-phil',
        onSelect: () => {
          try {
            window.sessionStorage.setItem(
              PHIL_HANDOFF_KEY,
              JSON.stringify({
                openLatest: false,
                modeKey: null,
                prompt: `Summarize what stands out on ${menu.title} right now and cite the underlying records.`,
                sourceContext: { cardTitle: menu.title, openId: cardKey },
                submitImmediately: false,
              }),
            );
          } catch {
            /* ignore storage restrictions */
          }
          window.dispatchEvent(
            new CustomEvent('ml-card-context-ask-phil', {
              detail: { title: menu.title, openId: cardKey },
            }),
          );
          window.dispatchEvent(new CustomEvent('ml-open-phil-island'));
        },
      },
    );

    if (cornerBtn || arrangeBtn) {
      entries.push({ kind: 'separator', id: 'sep-card-layout' });
    }

    if (cornerBtn) {
      entries.push({
        kind: 'action',
        id: 'resize-card',
        label: 'Step card size',
        icon: <Maximize2 size={14} />,
        testId: 'card-ctx-resize',
        onSelect: () => {
          if (isArranging) {
            resolveLiveCard(menu.cardEl, cardKey)
              .querySelector<HTMLButtonElement>('button[aria-label^="Change the size of"]')
              ?.click();
            return;
          }
          runInArrangeMode(menu.cardEl, cardKey, (card) => {
            card
              .querySelector<HTMLButtonElement>('button[aria-label^="Change the size of"]')
              ?.click();
          });
        },
      });
    }

    if (arrangeBtn) {
      entries.push(
        {
          kind: 'action',
          id: 'toggle-arrange',
          label: isArranging ? 'Done arranging' : 'Arrange workspace cards',
          icon: <LayoutGrid size={14} />,
          testId: 'card-ctx-arrange',
          onSelect: () => arrangeBtn.click(),
        },
        { kind: 'separator', id: 'sep-card-remove' },
        {
          kind: 'action',
          id: 'remove-card',
          label: 'Remove from workspace',
          icon: <Minus size={14} />,
          danger: true,
          testId: 'card-ctx-remove',
          onSelect: () => {
            const existingRemove = resolveLiveCard(
              menu.cardEl,
              cardKey,
            ).querySelector<HTMLButtonElement>('button[aria-label^="Remove "]');
            if (existingRemove) {
              existingRemove.click();
              return;
            }
            runInArrangeMode(menu.cardEl, cardKey, (card) => {
              card.querySelector<HTMLButtonElement>('button[aria-label^="Remove "]')?.click();
            });
          },
        },
      );
    }
  }

  return (
    <ContextMenu
      open={Boolean(menu)}
      x={menu?.x ?? 0}
      y={menu?.y ?? 0}
      label={menu ? `${menu.title} card actions` : 'Card actions'}
      header={menu?.title}
      entries={entries}
      returnFocusEl={
        menu?.cardEl.querySelector<HTMLElement>('button[data-opens]') ?? menu?.cardEl ?? null
      }
      onClose={onClose}
      testId="card-context-menu"
    />
  );
}

export function V8CardContextMenuHost({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<CardContextState | null>(null);

  const openForCard = (cardEl: HTMLElement, x: number, y: number) => {
    const title =
      cardEl.querySelector('h2')?.textContent?.trim() ||
      cardEl.getAttribute('aria-label') ||
      'Card';
    setMenu({ title, cardEl, x, y });
  };

  const handleContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (!target || target.closest(INTERACTIVE_EDIT_SELECTOR)) return;
    const cardEl = target.closest<HTMLElement>('article[data-page]');
    if (!cardEl) return;
    event.preventDefault();
    openForCard(cardEl, event.clientX, event.clientY);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) return;
    const target = event.target as HTMLElement | null;
    if (!target || target.closest(INTERACTIVE_EDIT_SELECTOR)) return;
    const cardEl = target.closest<HTMLElement>('article[data-page]');
    if (!cardEl) return;
    event.preventDefault();
    const rect = cardEl.getBoundingClientRect();
    openForCard(cardEl, rect.left + 24, rect.top + 32);
  };

  return (
    <div
      style={{ display: 'contents' }}
      onContextMenu={handleContextMenu}
      onKeyDown={handleKeyDown}
    >
      {children}
      <V8CardContextMenuOverlay menu={menu} onClose={() => setMenu(null)} />
    </div>
  );
}
