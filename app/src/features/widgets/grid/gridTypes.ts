/**
 * Types for the workspace card pages: one grid of cards per working page, moved by
 * dragging and resized by whole cells (.claude/plans/workspace-card-grid/spec.md, "The
 * card", "The grid", "Storage"; sizes per card in pages.md). The model in this folder
 * has no React and no network, so every rule is tested without a browser.
 */

import type { CardAccessPolicy } from './cardAccessPolicy';

/** The working pages that carry a card grid, in the words card keys use. */
export const CARD_PAGES = [
  'home',
  'finances',
  'grants',
  'donors',
  'programs',
  'events',
  'campaigns',
  'team',
  'team-chat',
  // The case management rooms, each dark behind its own flag until the rail shows it.
  'cases',
  'verification',
  'auditing',
] as const;
export type CardPage = (typeof CARD_PAGES)[number];

/** Canonical cyan accent for the standalone Team Chat workspace (matches DASHBOARD_TAB_ACCENTS['team-chat']). */
export const TEAM_CHAT_PAGE_ACCENT = '#0891b2';

/** Pages whose arrangement persists on this device until the shared placement and custom view tables add their tab check. */
const ROOMS_WITHOUT_SAVED_TAB: ReadonlySet<CardPage> = new Set<CardPage>([
  'events',
  'campaigns',
  'team',
  'team-chat',
  'cases',
  'verification',
  'auditing',
]);

/** True when this page can be saved to the workspace tables, false for the new rooms. */
export const cardPageHasSavedTab = (page: CardPage): boolean => !ROOMS_WITHOUT_SAVED_TAB.has(page);

/** Every card key matches this, bare or borrowed (pages.md). */
export const CARD_KEY_PATTERN = /^[a-z][a-z0-9.-]{0,79}$/;

/** Rows are this many pixels tall. */
export const GRID_ROW_HEIGHT = 172;
/** Cells sit this many pixels apart, both ways. */
export const GRID_GAP = 14;
/** The widest grid. Narrower pages drop to 3, 2, then 1 column. */
export const GRID_MAX_COLUMNS = 4;

/** A size in whole grid cells. */
export interface CardSize {
  colSpan: number;
  rowSpan: number;
}

/** The four ways a card face is drawn. Two or more cells each way is large. */
export type CardSizeClass = '1x1' | 'wide' | 'tall' | 'large';

/** The groups a card can belong to. Its group decides who sees it (access.md, "See"). */
export const CARD_GROUPS = [
  'money-totals',
  'accounts-and-payroll',
  'donor-detail',
  'grants',
  'programs',
] as const;
export type CardGroup = (typeof CARD_GROUPS)[number];

/**
 * Structured product rationale for a UI surface (DR-016). Compiled into
 * config/product/ui-surface-registry.json so Phil and Mind Light operators
 * can answer why any card exists on the platform.
 */
export interface CardPurpose {
  /** Valid job id from config/product-contract.yaml (for example PG-01, GR-04). */
  jobId: string;
  /** Concise operator-facing explanation of why this card exists on Mind Light. */
  why: string;
  /** Primary audience (defaults to nonprofit_staff). */
  audience?: string;
}

/** One card a page can show. Build it with `defineCard`, which checks it. */
export interface CardDefinition {
  /** The card's own name on its page, for example `runway`. */
  key: string;
  title: string;
  /** The page the card belongs to. It carries that page's colour wherever it is placed. */
  page: CardPage;
  group: CardGroup;
  /** It can be drawn from totals and counts alone, for a person who sees a summary. */
  hasSummaryFace: boolean;
  /** One fact: a single size, so no resize handle and nothing for the size button to do. */
  fixed: boolean;
  minSize: CardSize;
  maxSize: CardSize;
  defaultSize: CardSize;
  /** The sizes the size button cycles, smallest first, all inside the limits. */
  presets: readonly CardSize[];
  /** Optional per-card clearance, capability, confidential-case, and auditor read-only policy. */
  accessPolicy?: CardAccessPolicy;
  /** Structured platform purpose (DR-016), queryable by Mind Light operators. */
  purpose?: CardPurpose;
}

/** One card's place on a page. `key` is the key it is saved under on that page. */
export interface LayoutItem {
  key: string;
  /** Position in the flow, from zero. Removed cards are numbered after the visible ones. */
  order: number;
  colSpan: number;
  rowSpan: number;
  /** Taken off the page and back in the gallery. The row is kept; nothing is deleted. */
  removed: boolean;
}

/** A page's cards in order: visible ones first, then removed ones. */
export type CardLayout = readonly LayoutItem[];

/** A layout row as a store holds it. A null span means the card's default size. */
export interface SavedLayoutRow {
  key: string;
  order: number;
  colSpan: number | null;
  rowSpan: number | null;
  removed: boolean;
}

/** The cards a page can show, its own and borrowed, by the key each is saved under. */
export type CardCatalog = ReadonlyMap<string, CardDefinition>;
