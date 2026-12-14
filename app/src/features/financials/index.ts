export { default as FinancialsView } from './FinancialsView';
export { default as IntegrationsTab } from './tabs/IntegrationsTab';
export { default as VaultTab } from './tabs/VaultTab';
/**
 * Exposed so `src/config/integrations/catalog.test.ts` can assert that every
 * connector offering a Connect button is one this feature can actually connect.
 * That invariant spans the two modules, so it has to be checkable across them.
 */
export { LAUNCHER_PROVIDER_KEYS } from './integrations/connect-host/useConnectLauncher';

export { useFinancialsLogic as useFinancials } from './hooks/useFinancialsLogic';
export { useFinancialData } from './hooks/useFinancialData';
export { useOperatingFinance } from './hooks/useOperatingFinance';
export { FINANCIAL_TAB_ACCENT } from './theme/financialGlassTheme';
/**
 * The sub-tab catalog, exported so `workspaceRegistry.navigable.test.ts` can
 * hold every `financials:<subTab>` Phil target to a tab this body renders.
 */
export { FINANCIAL_TAB_GROUPS, RETIRED_FINANCE_TAB_HOMES } from './utils/financialsTabGroups';

/**
 * The connect-credential kit, exported because Phil's chat renders the Little
 * Green Light connect card inline and was carrying a third copy of this form.
 * Three copies is how the same defect got fixed twice and missed once: the
 * hairline-coloured key icon and the unreadable disabled button were present in
 * every copy, in slightly different ways.
 *
 * Exported as a unit on purpose. Taking the palette without the components, or a
 * component without the palette, reintroduces the mismatch these exist to stop.
 */
export { default as ConnectField } from './integrations/ConnectField';
export { default as ConnectWalkthrough } from './integrations/ConnectWalkthrough';
export {
  walkthroughFor,
  type ConnectWalkthrough as ConnectWalkthroughData,
} from './integrations/connectWalkthroughs';
export {
  LIGHT_CARD as CONNECT_CARD,
  STATUS_TINTS as CONNECT_STATUS_TINTS,
} from './integrations/connectFieldTheme';
export {
  buildFinancialCompositionRollup,
  type FinancialCompositionRollup,
  type BuildCompositionInput,
} from './utils/aggregateFinancialComposition';
export {
  OPERATING_FINANCE_COPY,
  deriveOperatingFinancePosture,
  resolveFinancialsDeferredIds,
} from './utils/operatingFinanceModel';
export { buildReportingReadiness, type ReportingReadiness } from './utils/reportingReadinessModel';
export { assertRestrictedAttribution } from './utils/restrictedAttributionGuard';
export { useReportingReadiness } from './hooks/useReportingReadiness';
export { PhilConnectHost } from './integrations/connect-host/PhilConnectHost';

/**
 * The Finance cards another page borrows (cells.md, "Borrowed cards": Home places
 * `finances.runway`, Programs `finances.budgets`), as a lazy entry. It resolves through
 * the Finances card registry, so a card that lands later is borrowable without a change
 * here: `borrowFinanceCards(['runway'])` gives the modules for a page's registry, and
 * `FinanceBorrowedData` mounts the data those cards read, switching on only their own
 * reads. The Finances page itself is never part of what this loads.
 */
export const loadFinanceCards = () =>
  // eslint-disable-next-line no-restricted-syntax -- a borrowing page loads the cards and their data with its own grid, not with every surface that imports this barrel
  import('./grid/financeCards');
export type { FinanceBorrowedDataProps } from './grid/financeCards';
export type { FinanceCardModule } from './grid/financeCardData';

/**
 * Borrowed Disbursements data reader for custom workspaces (for example, LIHEAP
 * allocation and payment proof cards). Lazy-loaded so Disbursements queries and
 * projections do not bundle with every surface that imports this barrel.
 */
export const loadDisbursementsBorrowedData = () =>
  // eslint-disable-next-line no-restricted-syntax -- a borrowing workspace loads disbursements data lazily instead of with every surface that imports this barrel
  import('./disbursements/DisbursementsBorrowedData');
export type {
  DisbursementsBorrowedDataProps,
  DisbursementsBorrowedSnapshot,
} from './disbursements/DisbursementsBorrowedData';
