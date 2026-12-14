/**
 * Reads for the two gallery cards in the library group (`playbooks` and `audit`).
 * Each card mounts only when placed from the gallery, and shares the exact React Query key
 * with its pop-up panel so opening the card does not fetch the same rows twice.
 */
import { useQuery } from '@tanstack/react-query';
import { listActiveGrantPlaybooks, type AuditEvent, type PhilGrantPlaybookRow } from '@api';
import { queryKeys } from '@lib/queryKeys';
import type { GrantsReadState } from '../../data/GrantsPageDataProvider';
import { useOrgGrantAuditEvents } from '../../../workspace-v2/hooks/useOrgGrantAuditEvents';

const PLAYBOOKS_STALE_MS = 1000 * 60 * 5;

export interface GrantPlaybooksRead {
  state: GrantsReadState;
  playbooks: PhilGrantPlaybookRow[];
  retry: () => void;
}

/** Active published grant playbooks, keyed identically to `PlaybooksPanel`. */
export function useGrantPlaybooksRead(nonprofitId: string): GrantPlaybooksRead {
  const orgId = nonprofitId.trim() || undefined;
  const query = useQuery({
    queryKey: queryKeys.grants.playbooks(orgId),
    staleTime: PLAYBOOKS_STALE_MS,
    enabled: Boolean(orgId),
    queryFn: (): Promise<PhilGrantPlaybookRow[]> => listActiveGrantPlaybooks(),
  });
  const state: GrantsReadState = query.isError ? 'failed' : query.isLoading ? 'loading' : 'ready';
  return {
    state,
    playbooks: query.data ?? [],
    retry: () => {
      void query.refetch();
    },
  };
}

export interface GrantAuditRead {
  state: GrantsReadState;
  events: AuditEvent[];
  retry: () => void;
}

/** Org-wide grant audit events, sharing the cache entry with `OrgAuditLog`. */
export function useGrantAuditRead(nonprofitId: string): GrantAuditRead {
  const audit = useOrgGrantAuditEvents(nonprofitId);
  const state: GrantsReadState = audit.error ? 'failed' : audit.loading ? 'loading' : 'ready';
  return {
    state,
    events: audit.events,
    retry: audit.refetch,
  };
}
