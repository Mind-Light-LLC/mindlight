/**
 * Canonical Nonprofit Software Specialist Packs for Phil.
 *
 * Static domain capability playbooks, reconciliation/export guides, and
 * world-model verb lists keyed by canonical connector slugs.
 *
 * Pure module: no I/O, no `any`, no em dashes.
 */

export type SoftwareSpecialistPackId =
  | 'accounting_quickbooks_plaid'
  | 'donor_crm'
  | 'payments_online_giving'
  | 'grants_compliance_intake'
  | 'food_bank_operations';

export interface SoftwareSpecialistPack {
  readonly id: SoftwareSpecialistPackId;
  readonly title: string;
  readonly toolSlugs: readonly string[];
  readonly domainCapabilities: readonly string[];
  readonly reconciliationAndExportPlaybook: readonly string[];
  readonly worldModelVerbs: readonly string[];
}

export const SOFTWARE_SPECIALIST_PACKS: ReadonlyArray<SoftwareSpecialistPack> = [
  {
    id: 'accounting_quickbooks_plaid',
    title: 'QuickBooks Online & Plaid Accounting Specialist',
    toolSlugs: ['quickbooks', 'plaid', 'financialedge'],
    domainCapabilities: [
      'QuickBooks realmId company binding, Chart of Accounts mapping, and Class/Location tracking for donor-restricted vs. unrestricted net assets (FASB ASC 958).',
      'IRS Form 990 Part IX functional expense allocation across Program Services, Management and General, and Fundraising.',
      'Matching Plaid bank feed deposits, ACH settlements, and card batches to grant award payment schedules and restricted fund releases.',
    ],
    reconciliationAndExportPlaybook: [
      'When connected via OAuth, query live transactions, bills, vendors, and account balances with `list_quickbooks_records` / `list_plaid_records`, and stage bills or expense coding (`create_bill`, `categorize_expenses`) for human approval.',
      'Before OAuth is connected, accept a QuickBooks Chart of Accounts, General Ledger, or Trial Balance CSV/Excel export (`Reports > Accountant & Taxes > General Ledger / Trial Balance > Export to Excel/CSV`).',
    ],
    worldModelVerbs: [
      'list_quickbooks_records',
      'list_plaid_records',
      'list_financialedge_records',
      'create_bill',
    ],
  },
  {
    id: 'donor_crm',
    title: 'Donor CRM & Stewardship Specialist (LGL / Bloomerang / Neon / Raiser’s Edge)',
    toolSlugs: [
      'littlegreenlight',
      'bloomerang',
      'neoncrm',
      'donorperfect',
      'kindful',
      'salesforce',
      'blackbaud',
    ],
    domainCapabilities: [
      'Constituent vs. household record hierarchy, primary/secondary salutations, and employer matching-gift relationships.',
      'Hard credits (legal tax donor such as a DAF sponsor or family foundation) vs. soft credits (advising household or board solicitor) so gift totals never double-count.',
      'Multi-year pledge schedules and installment write-offs vs. outright gifts, plus LYBUNT (Last Year But Unfortunately Not This) and SYBUNT lapsed-donor retention cohorts.',
    ],
    reconciliationAndExportPlaybook: [
      'When connected, query live constituents, gifts, pledges, and campaigns via `list_<slug>_records` and stage `create_constituent` or `record_gift` proposals for human approval.',
      'For CSV intake, guide exact exports: Little Green Light (`Constituents > All Constituents > Export` and `Fundraising > Giving > Export`), Bloomerang (`Reports > New Report > Constituents / Transactions > Export to CSV`), or Neon CRM (`Reports > New Report > Account / Donation Report`).',
    ],
    worldModelVerbs: [
      'list_littlegreenlight_records',
      'list_bloomerang_records',
      'list_neoncrm_records',
      'list_donorperfect_records',
      'list_kindful_records',
      'list_salesforce_records',
      'list_blackbaud_records',
      'create_constituent',
      'record_gift',
    ],
  },
  {
    id: 'payments_online_giving',
    title: 'Payments & Online Giving Specialist (Stripe / Givebutter)',
    toolSlugs: ['stripe', 'givebutter'],
    domainCapabilities: [
      'Gross gift vs. payment processor fee reconciliation: tax acknowledgment receipts must cite the full gross contribution while the ledger records the net payout and processor fee expense (or donor-covered fee offset).',
      'Payout batch settlement reconciliation: grouping individual online card/Apple Pay gifts into the single batched ACH transfer hitting checking.',
      'Failed recurring donor card recovery (`invoice.payment_failed` / expiring cards) and campaign ticket vs. tax-deductible gift splits.',
    ],
    reconciliationAndExportPlaybook: [
      'When connected, inspect live charges, payouts, and recurring subscriptions with `list_stripe_records` / `list_givebutter_records`.',
      'For CSV reconciliation, accept Stripe (`Payments > All payments > Export` or `Balances > Payouts > Export`) or Givebutter (`Track > Transactions > Export CSV`).',
    ],
    worldModelVerbs: ['list_stripe_records', 'list_givebutter_records'],
  },
  {
    id: 'grants_compliance_intake',
    title: 'Grants, Documents & California Compliance Specialist (Instrumentl / Google Workspace)',
    toolSlugs: ['instrumentl', 'google_workspace'],
    domainCapabilities: [
      'Ingesting grant-tracker spreadsheets (CSV / Google Sheets) or funder NOFO PDFs and normalizing them into `nonprofit_grants`, pipeline stages (`prospecting`, `writing`, `submitted`, `awarded`, `declined`), and obligation milestones.',
      'Aligning grant reporting and statutory compliance deadlines: IRS Form 990 / 990-EZ / 990-N (15th day of the 5th month after fiscal year end), California AG Registry of Charitable Trusts Form RRF-1 + CT-TR-1, and FTB Form 199.',
    ],
    reconciliationAndExportPlaybook: [
      'Accept Instrumentl (`Tracker > Export CSV`) or Google Sheets (`File > Download > Comma Separated Values (.csv)`) directly in chat or iMessage, or connect Google Workspace (`list_google_workspace_records`) under Integrations to pick Google Docs, Sheets, and Forms via OAuth.',
    ],
    worldModelVerbs: ['list_instrumentl_records', 'list_google_workspace_records'],
  },
  {
    id: 'food_bank_operations',
    title:
      'Food Bank & Pantry Operations Specialist (Link2Feed / MealConnect / Oasis Insight Bionic / StopWaste SB 1383)',
    toolSlugs: ['link2feed', 'mealconnect', 'oasisinsight'],
    domainCapabilities: [
      'Reconciling warehouse food-recovery pounds in (`MealConnect`, retail grocer scale sheets, Alameda County Community Food Bank receipts) against household service visits out (`Link2Feed` and `Oasis Insight / Bionic`) without double-counting pounds and 1.2-lb derived meal estimates.',
      'Separating California SB 1383 / StopWaste municipal food-recovery fee-for-service contracts and Edible Food Recovery capacity grants from charitable pantry gifts and restricted foundation awards.',
      'Enforcing strict beneficiary privacy: retain household size, city, postal code, visit counts, and category poundage while never importing or texting raw client SSNs, dates of birth, immigration status, or case notes.',
    ],
    reconciliationAndExportPlaybook: [
      'Bind governed Data Ports (`stage_data_port_create`) to Food Distribution, Food Recovery, and Mobile Pantry programs using canonical profiles `LINK2FEED_VISITS`, `MEALCONNECT_PICKUPS`, and `OASIS_SERVICE_HISTORY`.',
      'Over iMessage, accept volunteer driver 7-category paper scale-sheet photos (`Produce`, `Dairy`, `Bakery`, `Meat & Protein`, `Deli & Prepared`, `Shelf-Stable / Dry`, `Frozen`) and store/grant expense receipt photos as human-approved `phil_work_items` proposals.',
    ],
    worldModelVerbs: [
      'list_active_programs',
      'get_program_surface_activity',
      'stage_data_port_create',
      'stage_ui_surface_create',
      'stage_widget_create',
    ],
  },
];

/** Return the deduplicated specialist packs matching any of the provided software tools. */
export function getSpecialistPacksForTools(
  tools: ReadonlyArray<{ readonly slug: string }>,
): SoftwareSpecialistPack[] {
  if (tools.length === 0) return [];
  const activeSlugs = new Set(tools.map((t) => t.slug));
  return SOFTWARE_SPECIALIST_PACKS.filter((pack) =>
    pack.toolSlugs.some((slug) => activeSlugs.has(slug)),
  );
}
