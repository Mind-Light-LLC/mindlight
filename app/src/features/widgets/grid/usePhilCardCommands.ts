/**
 * Anywhere Phil card commands: lets Phil chat, Side Portal actions, or a card's "Fork as new
 * card" control create, fork, or tune a card directly on the active WorkspaceCardPage.
 */
import { useEffect, useRef } from 'react';
import { writeCardLensOverride, type CardLensOverride } from './cardLensStore';
import type { CardPage } from './gridTypes';

export const PHIL_CARD_COMMAND_EVENT = 'ml-phil-card-command';

export type PhilCardCommandDetail =
  | {
      readonly action: 'create';
      readonly page?: CardPage;
      readonly prompt: string;
      readonly title?: string;
    }
  | {
      readonly action: 'fork';
      readonly page?: CardPage;
      readonly cardKey?: string;
      readonly title?: string;
      readonly prompt: string;
    }
  | {
      readonly action: 'update';
      readonly page?: CardPage;
      readonly cardKey: string;
      readonly orgKey?: string | null;
      readonly patch: Omit<Partial<CardLensOverride>, 'updatedAt'>;
    }
  | {
      readonly action: 'open';
      readonly page?: CardPage;
      readonly cardKey: string;
      readonly period?: string;
      readonly category?: string;
    }
  | {
      readonly action: 'capture';
      readonly page?: CardPage;
      readonly cardKey: string;
      readonly detailText?: string;
    }
  | {
      readonly action: 'run_task';
      readonly page?: CardPage;
      readonly taskKey: string;
      /** Voice and remote channels must set confirmed: true only after explicit human confirmation. */
      readonly confirmed?: boolean;
    };

export function dispatchPhilCardCommand(detail: PhilCardCommandDetail): boolean {
  if (typeof window === 'undefined') return false;
  return window.dispatchEvent(
    new CustomEvent<PhilCardCommandDetail>(PHIL_CARD_COMMAND_EVENT, { detail }),
  );
}

export interface UsePhilCardCommandsOptions {
  readonly page: CardPage;
  readonly orgKey?: string | null;
  readonly arranging: boolean;
  readonly canDraft: boolean;
  readonly onExitArranging: () => void;
  readonly onStartDraft: (prompt: string) => void;
  readonly onOpenCard?: (cardKey: string) => void;
  readonly onCaptureCard?: (cardKey: string, detailText?: string) => void;
  readonly onRunTask?: (taskKey: string) => void;
  readonly resolveCardTitle: (cardKey: string) => string;
  readonly onAnnounce: (message: string) => void;
}

export function usePhilCardCommands(options: UsePhilCardCommandsOptions): void {
  const ref = useRef(options);
  ref.current = options;

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onCmd = (event: Event) => {
      if (!(event instanceof CustomEvent) || !event.detail || typeof event.detail !== 'object')
        return;
      const d = event.detail as PhilCardCommandDetail;
      const cur = ref.current;
      if (d.page && d.page !== cur.page) return;
      if (d.action === 'create' || d.action === 'fork') {
        const prompt = typeof d.prompt === 'string' ? d.prompt.trim() : '';
        if (!prompt) return;
        if (cur.arranging) cur.onExitArranging();
        if (!cur.canDraft) {
          cur.onAnnounce('Custom card drafting is not enabled on this page right now.');
          return;
        }
        cur.onAnnounce(
          d.action === 'fork' && d.title?.trim()
            ? `Phil is drafting "${d.title.trim()}" on this page.`
            : 'Phil is drafting your new card on this page.',
        );
        cur.onStartDraft(prompt);
      } else if (d.action === 'update') {
        const key = typeof d.cardKey === 'string' ? d.cardKey.trim() : '';
        if (!key || !d.patch || typeof d.patch !== 'object') return;
        writeCardLensOverride({
          page: cur.page,
          cardKey: key,
          orgKey: d.orgKey ?? cur.orgKey,
          patch: d.patch,
          scope: d.patch.scope ?? 'personal',
          updatedBy: 'phil',
        });
        cur.onAnnounce(`Phil updated ${cur.resolveCardTitle(key)} lens. Reset to default anytime.`);
      } else if (d.action === 'open') {
        const key = typeof d.cardKey === 'string' ? d.cardKey.trim() : '';
        if (!key || !cur.onOpenCard) return;
        if (cur.arranging) cur.onExitArranging();
        cur.onOpenCard(key);
        cur.onAnnounce(`Opened ${cur.resolveCardTitle(key)}.`);
      } else if (d.action === 'capture') {
        const key = typeof d.cardKey === 'string' ? d.cardKey.trim() : '';
        if (!key) return;
        if (cur.arranging) cur.onExitArranging();
        if (cur.onCaptureCard) cur.onCaptureCard(key, d.detailText);
        else cur.onOpenCard?.(key);
        cur.onAnnounce(`Opened ${cur.resolveCardTitle(key)} to add details.`);
      } else if (d.action === 'run_task') {
        const key = typeof d.taskKey === 'string' ? d.taskKey.trim() : '';
        if (!key) return;
        if (!d.confirmed) {
          cur.onAnnounce(`Confirm before running ${cur.resolveCardTitle(key)}.`);
          return;
        }
        cur.onRunTask?.(key);
        cur.onAnnounce(`Running ${cur.resolveCardTitle(key)}.`);
      }
    };
    window.addEventListener(PHIL_CARD_COMMAND_EVENT, onCmd);
    return () => window.removeEventListener(PHIL_CARD_COMMAND_EVENT, onCmd);
  }, []);
}
