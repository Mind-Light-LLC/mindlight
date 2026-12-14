/**
 * Maps Phil workflow draft payloads into the shape expected by `EntityCreatedCard`.
 */

export type PhilEntityCardPayload =
  | {
      type: 'event';
      id: string;
      title: string;
      status: string;
      date?: string;
      location?: string;
    }
  | {
      type: 'program';
      id: string;
      title: string;
      status: string;
    };

export const buildEntityCardFromEventDraft = (draft: unknown): PhilEntityCardPayload | null => {
  if (!draft || typeof draft !== 'object') return null;
  const d = draft as Record<string, unknown>;
  const title = typeof d.title === 'string' ? d.title : null;
  const eventId = typeof d.eventId === 'string' ? d.eventId : null;
  const shellCreated = Boolean(d.shellCreated);
  if (!title && !eventId && !shellCreated) return null;

  const status =
    shellCreated && eventId
      ? 'draft in workspace'
      : shellCreated
        ? 'draft'
        : 'needs date or venue to save';

  return {
    type: 'event',
    id: eventId || 'draft',
    title: title || 'Event draft',
    status,
    date: typeof d.startDate === 'string' ? d.startDate : undefined,
    location:
      typeof d.venueName === 'string'
        ? d.venueName
        : typeof d.venueAddress === 'string'
          ? d.venueAddress
          : undefined,
  };
};

export const buildEntityCardFromProgramDraft = (draft: unknown): PhilEntityCardPayload | null => {
  if (!draft || typeof draft !== 'object') return null;
  const d = draft as Record<string, unknown>;
  const name = typeof d.name === 'string' ? d.name : null;
  const programId = typeof d.programId === 'string' ? d.programId : null;
  const shellCreated = Boolean(d.shellCreated);
  if (!name && !programId && !shellCreated) return null;

  const rawStatus = typeof d.status === 'string' ? d.status : 'planning';
  const status =
    shellCreated && programId
      ? `${rawStatus} in workspace`
      : shellCreated
        ? rawStatus
        : 'needs a program name to save';

  return {
    type: 'program',
    id: programId || 'draft',
    title: name || 'Program draft',
    status,
  };
};

/** Prefer a saved entity card when both drafts exist; otherwise first available. */
export const buildEntityCardFromPhilWorkOutput = (data: {
  eventDraft?: unknown;
  programDraft?: unknown;
}): PhilEntityCardPayload | null => {
  const eventCard = buildEntityCardFromEventDraft(data.eventDraft);
  const programCard = buildEntityCardFromProgramDraft(data.programDraft);
  if (eventCard?.type === 'event' && eventCard.id !== 'draft') return eventCard;
  if (programCard?.type === 'program' && programCard.id !== 'draft') return programCard;
  return eventCard ?? programCard ?? null;
};
