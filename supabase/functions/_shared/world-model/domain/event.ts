/**
 * Event entity — scheduled events owned by an organization.
 *
 * Unifies: buildOrgContextPack eventsLite, public-org-context events,
 * crossPillarSnapshot event counts, and the `nonprofit_events` table.
 */

import type { BaseEntity, EntityId, ISODateTime } from './types.ts';

export type EventStatus = 'scheduled' | 'in_progress' | 'completed' | 'canceled' | string;

/**
 * Event — a scheduled happening (fundraiser, volunteer day, board meeting, etc.).
 */
export type Event = BaseEntity & {
  nonprofitId: EntityId;
  /** The program this event is associated with (nullable). */
  programId: EntityId | null;
  title: string;
  description: string | null;
  status: EventStatus;
  startDate: ISODateTime | null;
  endDate: ISODateTime | null;
  location: string | null;
  isPublic: boolean;
};

/** Lite projection for context packs. */
export type EventSummary = Pick<Event, 'id' | 'title' | 'startDate'>;

/** Public projection for Discovery Map. */
export type EventPublicSummary = Pick<Event, 'title' | 'startDate'>;
