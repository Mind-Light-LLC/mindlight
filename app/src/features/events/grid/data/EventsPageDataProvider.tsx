/**
 * One read for every card on the Events card page. The provider takes events, RSVPs and
 * tickets from the workspace payload the Events tabs already use, and makes the tabs' other
 * reads once through `@api`: the auction catalog, the five lists behind the organization
 * calendar, and the next event's ticket types. Cards read the result through
 * `useEventsPageData` and never call these themselves. The provider writes nothing.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { eventsApi, financialsApi, fiscalPeriodsApi, grantMilestonesApi, grantsApi } from '@api';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import {
  eventRows,
  nextEventOf,
  organizationReads,
  readOf,
  rsvpRows,
  settledRows,
  textOf,
  ticketRows,
  ticketTypeRows,
  type EventsPageData,
  type SettledRows,
} from './eventsPageData';

const EventsPageDataContext = createContext<EventsPageData | null>(null);

/** Hands cards a value built elsewhere: a fixture, a preview, or a page that borrows a card. */
export function EventsPageDataValue(props: { value: EventsPageData; children: ReactNode }) {
  const { value, children } = props;
  return <EventsPageDataContext.Provider value={value}>{children}</EventsPageDataContext.Provider>;
}

/** What every Events card reads. Throws outside a provider, which is a wiring mistake. */
export function useEventsPageData(): EventsPageData {
  const value = useContext(EventsPageDataContext);
  if (!value) throw new Error('useEventsPageData needs an EventsPageDataProvider above it.');
  return value;
}

interface ProviderProps {
  nonprofitId: string;
  /** Where the workspace payload stands, when the page knows. The payload cannot say. */
  workspaceLoading?: boolean;
  workspaceError?: string | null;
  /** Pins the clock in tests. */
  now?: Date;
  children: ReactNode;
}

/** A settled read and the key it was made for, so a stale answer reads as still loading. */
interface Held<T> {
  key: string;
  settled: T;
}

export function EventsPageDataProvider({
  nonprofitId,
  workspaceLoading = false,
  workspaceError = null,
  now,
  children,
}: ProviderProps) {
  const workspace = useWorkspaceData();
  const [attempt, setAttempt] = useState(0);
  const events = useMemo(() => eventRows(workspace.events), [workspace.events]);
  const nextEventId = nextEventOf(events, now ?? new Date())?.id ?? null;

  const organizationKey = `${nonprofitId}:${attempt}`;
  const [organization, setOrganization] = useState<Held<SettledRows[]> | null>(null);
  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([
      eventsApi.listAuctionItems(nonprofitId),
      grantsApi.listApplicationsEnriched(nonprofitId),
      grantMilestonesApi.listForNonprofit(nonprofitId),
      fiscalPeriodsApi.list(nonprofitId),
      financialsApi.listRecurringExpenses(nonprofitId),
      financialsApi.listInvoices(nonprofitId),
    ]).then((results) => {
      if (!cancelled) setOrganization({ key: organizationKey, settled: results.map(settledRows) });
    });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, organizationKey]);

  const typesKey = `${nextEventId}:${attempt}`;
  const [ticketTypes, setTicketTypes] = useState<Held<SettledRows> | null>(null);
  useEffect(() => {
    if (!nextEventId) return undefined;
    let cancelled = false;
    void Promise.allSettled([eventsApi.listTicketTypes(nextEventId)]).then(([result]) => {
      if (!cancelled) setTicketTypes({ key: typesKey, settled: settledRows(result) });
    });
    return () => {
      cancelled = true;
    };
  }, [nextEventId, typesKey]);

  const { refresh, nonprofit, rsvps, tickets } = workspace;
  const value = useMemo<EventsPageData>(() => {
    const held = organizationReads(
      organization?.key === organizationKey ? organization.settled : null,
    );
    const types = ticketTypes?.key === typesKey ? ticketTypes.settled : null;
    return {
      nonprofitId,
      letterhead: { name: textOf(nonprofit?.name), ein: textOf(nonprofit?.ein) },
      events,
      rsvps: rsvpRows(rsvps),
      tickets: ticketRows(tickets),
      volunteerShifts: null,
      ticketTypes:
        nextEventId && types?.rows
          ? { eventId: nextEventId, types: ticketTypeRows(types.rows) }
          : null,
      auctionItems: held.auctionItems,
      calendar: held.calendar,
      reads: {
        workspace: readOf(workspaceLoading, workspaceError),
        // With no next event there is nothing to read, so the read stands ready and empty.
        ticketTypes: nextEventId ? readOf(!types, types?.error ?? null) : readOf(false, null),
        ...held.reads,
      },
      retry: () => {
        refresh({ background: true });
        setAttempt((n) => n + 1);
      },
    };
  }, [
    nonprofitId,
    nonprofit,
    events,
    rsvps,
    tickets,
    nextEventId,
    organization,
    organizationKey,
    ticketTypes,
    typesKey,
    workspaceLoading,
    workspaceError,
    refresh,
  ]);
  return <EventsPageDataValue value={value}>{children}</EventsPageDataValue>;
}
