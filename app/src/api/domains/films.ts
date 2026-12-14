/**
 * @module api/domains/films
 *
 * The Mind Light Films side of the API surface, in one place: the saved service
 * brief from /work-with-us, and the invoices that follow when a brief becomes a
 * project. Two files, one business, one barrel entry.
 *
 * Extracted 2026-08-22 when adding invoicing pushed `src/api/index.ts` one line
 * past the 400 hard cap. The two feature blocks it replaces were 24 lines of
 * explicit re-exports; this is one, and the next film-side domain costs nothing.
 * Same move `financialsStripeConnect.ts` made out of `financials.ts`.
 */
export { saveFilmBrief, getMyFilmBrief } from './filmBriefs';
export type {
  FilmBriefSelections,
  SaveFilmBriefArgs,
  SaveFilmBriefResult,
  FilmBriefRecord,
  GetFilmBriefResult,
} from './filmBriefs';

export {
  getMyFilmInvoices,
  listAllFilmInvoices,
  createFilmInvoice,
  formatInvoiceAmount,
} from './filmInvoices';
export type {
  FilmInvoiceRecord,
  FilmInvoiceStatus,
  FilmInvoiceKind,
  ListFilmInvoicesResult,
  CreateFilmInvoiceArgs,
  CreateFilmInvoiceResult,
} from './filmInvoices';
