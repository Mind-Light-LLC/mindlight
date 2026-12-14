/**
 * One read for every card on the Team card page. The provider makes the reads the Team tabs
 * make today, once each: the Board's (`boardItemsApi.list`, with outbound messages when
 * outbound approval is on), Routing's (`capabilityRoutesApi.load`) and, behind its gate, the
 * organization's record (`orgAssertionsApi.listOrgRecordFacts`). The roster and invitations
 * come from the workspace, which already holds them. Cards read the result through
 * `useTeamPageData`. The provider itself writes nothing.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  boardItemsApi,
  capabilityRoutesApi,
  fieldProposalReviewApi,
  orgAssertionsApi,
  outboundMessagesApi,
  type BoardItems,
  type CapabilityRoutingState,
  type FieldProposal,
  type OrgAssertionRow,
  type TeamInvitation,
} from '@api';
import { isOutboundApprovalEnabled } from '@features/outbound';
import type { TeamRosterRow } from '../../internal/components/routing/routingModel';
import { pendingOutboundCount, readOf, type TeamPageData, type TeamRead } from './teamPageData';

const TeamPageDataContext = createContext<TeamPageData | null>(null);

/** Hands cards a value built elsewhere: a fixture or a preview. */
export function TeamPageDataValue(props: { value: TeamPageData; children: ReactNode }) {
  return (
    <TeamPageDataContext.Provider value={props.value}>{props.children}</TeamPageDataContext.Provider>
  );
}

/** What every Team card reads. Throws outside a provider, which is a wiring mistake. */
export function useTeamPageData(): TeamPageData {
  const value = useContext(TeamPageDataContext);
  if (!value) throw new Error('useTeamPageData needs a TeamPageDataProvider above it.');
  return value;
}

type Fetched<T> = { data: T | null; error: string | null };
type ReadResult<T> = { data: T | null; read: TeamRead };

/** Runs one read, and again on every retry. Null means the read is switched off. */
function useTeamRead<T>(fetch: (() => Promise<Fetched<T>>) | null, attempt: number): ReadResult<T> {
  const [result, setResult] = useState<ReadResult<T>>({
    data: null,
    read: readOf(fetch !== null, null),
  });
  useEffect(() => {
    if (!fetch) {
      setResult({ data: null, read: readOf(false, null) });
      return undefined;
    }
    let live = true;
    setResult({ data: null, read: readOf(true, null) });
    fetch()
      .catch((): Fetched<T> => ({ data: null, error: 'Could not reach the server.' }))
      .then(({ data, error }) => {
        if (!live) return;
        // A read that answers with neither data nor a message still did not load.
        const message = error ?? (data === null ? 'Could not load.' : null);
        setResult({ data: message ? null : data, read: readOf(false, message) });
      });
    return () => {
      live = false;
    };
  }, [fetch, attempt]);
  return result;
}

interface BoardRead {
  items: BoardItems;
  pendingOutbound: number | null;
}

interface ProviderProps {
  /** The open organization. */
  nonprofitId: string;
  /** The workspace's roster, as `TeamView` hands it to its tabs. */
  team: TeamRosterRow[];
  /** The workspace's staff invitations. */
  invitations: TeamInvitation[];
  /** The signed-in person. */
  userId: string | null | undefined;
  /** `useWorkspace().orgRecordModelV2Enabled === true`. Off, the record is never read. */
  orgRecordVisible: boolean;
  /** `isFieldReportReviewEnabled()`. Off, field proposals are never read. */
  fieldReportsEnabled?: boolean;
  children: ReactNode;
}

export function TeamPageDataProvider({
  nonprofitId,
  team,
  invitations,
  userId,
  orgRecordVisible,
  fieldReportsEnabled = false,
  children,
}: ProviderProps) {
  const outboundOn = isOutboundApprovalEnabled();
  const [attempt, setAttempt] = useState(0);

  const loadBoard = useCallback(async (): Promise<Fetched<BoardRead>> => {
    const [board, outbound] = await Promise.all([
      boardItemsApi.list(nonprofitId),
      outboundOn ? outboundMessagesApi.listForNonprofit(nonprofitId) : null,
    ]);
    if (board.error || !board.data) return { data: null, error: 'Could not load the board.' };
    // The Board tab drops a failed outbound read. Here it stays unknown, never zero.
    const pendingOutbound =
      outbound === null ? 0 : outbound.error ? null : pendingOutboundCount(outbound.data);
    return { data: { items: board.data, pendingOutbound }, error: null };
  }, [nonprofitId, outboundOn]);

  const loadRouting = useCallback(async (): Promise<Fetched<CapabilityRoutingState>> => {
    const { data, error } = await capabilityRoutesApi.load(nonprofitId);
    return error || !data ? { data: null, error: 'Could not load routing.' } : { data, error: null };
  }, [nonprofitId]);

  const loadRecord = useCallback(async (): Promise<Fetched<OrgAssertionRow[]>> => {
    const { data, error } = await orgAssertionsApi.listOrgRecordFacts(nonprofitId);
    return error
      ? { data: null, error: error.message || 'Unable to load organizational record.' }
      : { data: data ?? [], error: null };
  }, [nonprofitId]);

  const loadFieldReports = useCallback(async (): Promise<Fetched<FieldProposal[]>> => {
    const { data, error } = await fieldProposalReviewApi.listPending(nonprofitId);
    if (error || !data) {
      return { data: null, error: error?.message || 'Could not load field reports.' };
    }
    const payload = data as { proposals?: FieldProposal[] };
    return { data: Array.isArray(payload.proposals) ? payload.proposals : [], error: null };
  }, [nonprofitId]);

  const board = useTeamRead(loadBoard, attempt);
  const routing = useTeamRead(loadRouting, attempt);
  const record = useTeamRead(orgRecordVisible ? loadRecord : null, attempt);
  const fieldReports = useTeamRead(fieldReportsEnabled ? loadFieldReports : null, attempt);

  const value: TeamPageData = {
    nonprofitId,
    userId: userId ?? null,
    team,
    invitations,
    board: board.data?.items ?? null,
    pendingOutbound: board.data ? board.data.pendingOutbound : null,
    routing: routing.data,
    orgRecordVisible,
    orgFacts: record.data,
    fieldReportsEnabled,
    fieldReports: fieldReports.data,
    reads: {
      board: board.read,
      routing: routing.read,
      orgRecord: record.read,
      fieldReports: fieldReports.read,
    },
    retry: () => setAttempt((count) => count + 1),
  };
  return <TeamPageDataValue value={value}>{children}</TeamPageDataValue>;
}
