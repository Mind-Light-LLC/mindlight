/**
 * @module features/flags
 *
 * Flag it: the in-workspace bug channel (docs/engineering/FLAG_IT_PROGRAM.md).
 * A door calls `openFlagIt`; `FlagItHost`, mounted once in the scene chrome,
 * opens the sheet. `openFlagTrail` opens Your flags the same way through
 * `FlagTrailPane`, which the host renders; its two doors are the receipt's
 * link and the reporter email's `?flags=<uuid>&answer=fixed|still` link, read
 * by `flagTrailQuery.ts`. Import only via this barrel (`@features/flags`).
 */
export { FlagItHost, type FlagItHostProps } from './FlagItHost';
export { hasFlagItHost, openFlagIt, type FlagItDetail, type FlagItSource } from './flagItBus';
export { FlagTrailPane, openFlagTrail, type FlagTrailPaneProps } from './FlagTrailPane';
