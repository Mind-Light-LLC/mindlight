/**
 * What a Donors card learns from its host page: the people read (the full provider's fold
 * on the Donors page, or one donor list read on a page that borrows Today, such as Home),
 * and the page's doors (the importer, the Outreach state an old address asked for, which
 * cards the page can open). A borrowing page has no doors and the defaults apply.
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { OutreachState } from '../../donor-outreach-log/outreachModel';
import { useDonorList } from '../../hooks/useDonorList';
import { foldPeople, useDonorCardData, type DonorPeople } from './DonorCardData';

export interface DonorPeopleRead {
  /** What Today's pop-up hands to the tab bodies it reuses. */
  nonprofitId?: string;
  donations: unknown[];
  people: DonorPeople;
  /** Reads the donor list again after a failed read. */
  retry: () => void;
}

const DonorPeopleContext = createContext<DonorPeopleRead | null>(null);

/** Today's people. Read inside `DonorPeopleProvider` or `DonorPeopleFromCardData` only. */
export function useDonorPeople(): DonorPeopleRead {
  const value = useContext(DonorPeopleContext);
  if (!value) {
    throw new Error('useDonorPeople is read inside DonorPeopleProvider or the Donors page only.');
  }
  return value;
}

interface ProviderProps {
  nonprofitId?: string;
  /** The workspace gift rows, as `useWorkspaceData` holds them. */
  donations: unknown[];
  /** Pins the clock in tests. */
  now?: Date;
  /** Runs before the donor list is read again, for a page that can refresh its own rows. */
  onRetry?: () => void;
  children: ReactNode;
}

interface ReaderProps extends Omit<ProviderProps, 'onRetry'> {
  retry: () => void;
}

/** One donor list read, folded. Remounted by its key to read again. */
function PeopleReader({ nonprofitId, donations, now, retry, children }: ReaderProps) {
  const { donors, loading, error, contactsTruncated } = useDonorList(nonprofitId, donations);
  const value = useMemo<DonorPeopleRead>(
    () => ({
      nonprofitId,
      donations,
      people: foldPeople({ donors, loading, error, contactsTruncated }, donations, now ?? new Date()),
      retry,
    }),
    [nonprofitId, donations, donors, loading, error, contactsTruncated, now, retry],
  );
  return <DonorPeopleContext.Provider value={value}>{children}</DonorPeopleContext.Provider>;
}

/**
 * The read a borrowing page wraps the Today card in. Try again mounts the reader anew,
 * which is the only way the donor list hook reads its contacts a second time.
 */
export function DonorPeopleProvider({ onRetry, ...props }: ProviderProps) {
  const [attempt, setAttempt] = useState(0);
  const retry = useMemo(
    () => () => {
      onRetry?.();
      setAttempt((n) => n + 1);
    },
    [onRetry],
  );
  return <PeopleReader key={attempt} retry={retry} {...props} />;
}

/** Inside the Donors page: the people the full provider already folded. */
export function DonorPeopleFromCardData({
  retry,
  children,
}: {
  retry: () => void;
  children: ReactNode;
}) {
  const { nonprofitId, donations, people } = useDonorCardData();
  const value = useMemo<DonorPeopleRead>(
    () => ({ nonprofitId, donations, people, retry }),
    [nonprofitId, donations, people, retry],
  );
  return <DonorPeopleContext.Provider value={value}>{children}</DonorPeopleContext.Provider>;
}

export interface DonorsPageDoors {
  /** Opens the giving-history importer the Donors page mounts. */
  importGiving?: () => void;
  /** Opens a card's pop-up by key on the Donors page (used by `setup` stencil buttons). */
  readonly openCard?: (key: string) => void;
  /** `activity` opens Outreach on Waiting and `mailers` on Drafts (deepLinks.ts). */
  outreachState: OutreachState;
  /** The keys of every card this page can open, by the key each is saved under. */
  cardKeys: ReadonlySet<string>;
}

const DonorsPageContext = createContext<DonorsPageDoors>({
  outreachState: 'drafts',
  cardKeys: new Set(),
});

export const DonorsPageProvider = DonorsPageContext.Provider;

/** The page's doors, or the defaults on a page that has none. */
export function useDonorsPage(): DonorsPageDoors {
  return useContext(DonorsPageContext);
}
