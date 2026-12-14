/**
 * The four pages' lazy card entries, each reached only through its feature barrel and
 * turned into a host: the page's own data provider around the page's own card. This
 * module is a chunk of its own (`pageEntry` in `index.ts`), and each barrel loads from
 * here when its card is first drawn or opened, so no page barrel, and none of the lists
 * of files each one preloads, rides in Home's first load. Measured on 2026-11-10: with
 * the four imported statically, Home's lazy load beyond the eager set went from 595 KB
 * to 1,342 KB gzipped.
 */
import type { FinanceBorrowedDataProps } from '@features/financials';
import type { BorrowedHost, BorrowedHostProps } from './borrowCard';

/** Finances switches on only the reads of the cards named here. */
const RUNWAY_KEYS: readonly string[] = ['runway'];

function missing(page: string, title: string): Error {
  return new Error(`The ${page} page no longer hands over its ${title} card.`);
}

/** Cash on hand: the Finance card module and the reads it names, never the Finances page. */
async function loadRunway(): Promise<BorrowedHost> {
  // eslint-disable-next-line no-restricted-syntax -- the Finances barrel loads when its borrowed card is first drawn on Home, never with Home itself
  const finances = await import('@features/financials');
  const cards = await finances.loadFinanceCards();
  const [module] = cards.borrowFinanceCards(RUNWAY_KEYS);
  if (!module) throw missing('Finances', 'Cash on hand');
  const { FinanceBorrowedData } = cards;
  return function RunwayHost({ org, openTab, children }: BorrowedHostProps) {
    // The workspace row itself, so the Finances reads see the same object on every render.
    const nonprofit = org.row as FinanceBorrowedDataProps['nonprofit'];
    return (
      <FinanceBorrowedData nonprofit={nonprofit} keys={RUNWAY_KEYS} setDashboardTab={openTab}>
        {children(module)}
      </FinanceBorrowedData>
    );
  };
}

/** Deadlines: the Grants host, which resolves inside the Grants chunk (its known cost). */
async function loadDeadlines(): Promise<BorrowedHost> {
  // eslint-disable-next-line no-restricted-syntax -- the Grants barrel loads when its borrowed card is first drawn on Home, never with Home itself
  const { GrantsCardsHost } = await import('@features/grants');
  return function DeadlinesHost({ org, children }: BorrowedHostProps) {
    return (
      <GrantsCardsHost nonprofitId={org.id}>{(cards) => children(cards.deadlines)}</GrantsCardsHost>
    );
  };
}

/**
 * Today: the card module and its one donor list read. The gift rows are the workspace's,
 * the same ones the Donors page hands its own provider, so nothing of that page mounts.
 */
async function loadToday(): Promise<BorrowedHost> {
  // eslint-disable-next-line no-restricted-syntax -- the Donors barrel loads when its borrowed card is first drawn on Home, never with Home itself
  const donors = await import('@features/donors');
  const module = await donors.loadDonorsTodayCard();
  const { DonorPeopleProvider } = donors;
  return function TodayHost({ org, children }: BorrowedHostProps) {
    return (
      <DonorPeopleProvider nonprofitId={org.id} donations={org.donations}>
        {children(module)}
      </DonorPeopleProvider>
    );
  };
}

/** People enrolled: the card module and the narrow programs read Programs hands over. */
async function loadEnrolled(): Promise<BorrowedHost> {
  // eslint-disable-next-line no-restricted-syntax -- the Programs barrel loads when its borrowed card is first drawn on Home, never with Home itself
  const programs = await import('@features/programs');
  const { cards, Data } = await programs.loadProgramsBorrowedCards();
  const module = cards.find((each) => each.card.key === 'enrolled');
  if (!module) throw missing('Programs', 'People enrolled');
  return function EnrolledHost({ org, children }: BorrowedHostProps) {
    return <Data nonprofitId={org.id}>{children(module)}</Data>;
  };
}

/** Each borrowed card's page entry, by the card's key on its own page. */
export const PAGE_ENTRIES = {
  runway: loadRunway,
  deadlines: loadDeadlines,
  today: loadToday,
  enrolled: loadEnrolled,
} satisfies Record<string, () => Promise<BorrowedHost>>;
