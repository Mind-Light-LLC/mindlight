/** Reporting and filings cards (cells.md, finance-cards-reporting). */
import type { FinanceCardModule } from '../../financeCardData';
import { auditCard } from './auditCard';
import { boardPacketCard } from './boardPacketCard';
import { booksCpaCard } from './booksCpaCard';
import { donorGivingCard } from './donorGivingCard';
import { statementsCard } from './statementsCard';
import { taxCard } from './taxCard';
import { upNextCard } from './upNextCard';

/** In pages.md order: the stack on the page, books-cpa close card, then gallery cards. */
export const REPORTING_CARDS: readonly FinanceCardModule[] = [
  upNextCard,
  booksCpaCard,
  boardPacketCard,
  taxCard,
  statementsCard,
  donorGivingCard,
  auditCard,
];
