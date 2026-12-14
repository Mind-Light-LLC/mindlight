import type { ReactNode } from 'react';

export interface SavedWorkspacePage {
  id: string;
  title: string;
  pinned: boolean;
}

export type SavedPagesState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'stale'; pages: readonly SavedWorkspacePage[]; retry: () => void }
  | { status: 'ready'; pages: readonly SavedWorkspacePage[] };

export interface PageDecision {
  title: string;
  detail: string;
  dueLabel?: string;
  actionLabel: string;
  onOpen: () => void;
}

export type NextDecisionState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'empty' }
  | { status: 'ready'; decision: PageDecision }
  | { status: 'stale'; decision: PageDecision; refresh: () => void };

export type PageActionResult = { ok: true } | { ok: false; error: string };

export interface PageActions {
  create: (title: string) => Promise<PageActionResult>;
  rename: (pageId: string, title: string) => Promise<PageActionResult>;
  pin: (pageId: string, pinned: boolean) => Promise<PageActionResult>;
  archive: (pageId: string) => Promise<PageActionResult>;
}

export interface WorkspacePageShellProps {
  workspaceLabel: string;
  accent: string;
  pages: SavedPagesState;
  selectedPageId: string | null;
  nextDecision: NextDecisionState;
  onSelectPage: (pageId: string | null) => void;
  onAddWidget: () => void;
  actions: PageActions;
  children: ReactNode;
}
