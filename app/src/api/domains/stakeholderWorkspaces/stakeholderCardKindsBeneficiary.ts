/**
 * Catalog entry for the beneficiary (Households and Community Members) discipline.
 * Every workspace tab packs cleanly into a 4-column V8 bento grid (`1x1 | 2x1 | 2x2 | 4x1`).
 * Zero `any`, zero em dashes.
 */
import {
  L,
  ROOMS_SETTINGS,
  card,
  connections,
  room,
  type StakeholderCatalogEntry,
} from './stakeholderCardParts';

const d = (raw: string): [string, string, string, string] => {
  const [h = '', s = '', a = '', t = ''] = raw.split('|');
  return [h, s, a, t];
};

const benConnections2x1 = { ...connections, defaultSpan: '2x1' as const };

export const BENEFICIARY_CATALOG_ENTRY: StakeholderCatalogEntry = {
  kind: 'beneficiary',
  label: 'Program participant',
  primaryRooms: [
    room('home', 'My Benefits', 'LayoutDashboard', 'primary', 0, [
      card(
        'pass-balance',
        'Mind Light Pass',
        '2x1',
        'Active benefits, pantry windows, and approved credits',
        L.pass,
        d(
          'No pass yet|Your nonprofit sets up your pass for groceries, transit, and approved support.|Contact your nonprofit|settings:organization-profile',
        ),
        {
          actionId: 'beneficiaries.benefits.overview',
          authority: 'auto',
          documentTitle: 'Household Active Benefits and Support Summary.pdf',
          documentClause: 'Strictly household-private RLS: never visible to donors or funders.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'chart', variant: 'meters' },
        },
      ),
      card(
        'track-assistance-claim',
        'Assistance application and status',
        '2x1',
        'Confidential utility, stipend, and transit requests',
        L.household,
        d(
          'No active requests|Submit confidential assistance requests reusing verified documents on file.|Request support|tab:home',
        ),
        {
          actionId: 'beneficiaries.assistance.track_claim',
          authority: 'approve',
          documentTitle: 'Confidential Household Assistance Status Letter.pdf',
          documentClause: 'Reuses verified vault proof so you never repeat intake paperwork.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'actions' },
        },
      ),
      card(
        'ben-allowed-merchants',
        'Approved merchant guardrails',
        '2x1',
        'Grocery, transit, and utility MCC categories active on your pass',
        L.pass,
        d(
          'No merchant rules yet|Approved categories display here once your pass activates.|Open benefits|tab:home',
        ),
        {
          authority: 'auto',
          defaultRelayTarget: 'beneficiary',
          stencil: { kind: 'chart', variant: 'strip' },
        },
      ),
      card(
        'ben-zero-pii-shield',
        'Zero-PII privacy protection',
        '2x1',
        'Proof that zero SSN, address, or case notes appear on your card',
        L.household,
        d(
          'Privacy active|Your household identity stays strictly isolated from funders and donors.|Open vault|tab:documents',
        ),
        { authority: 'auto', defaultRelayTarget: 'beneficiary', stencil: { kind: 'checklist' } },
      ),
    ]),
    room('pantry', 'Food & Pantry', 'Layers', 'primary', 1, [
      card(
        'pantry-slot-reservation',
        'Pantry pickup window reservation',
        '2x1',
        'Weekly express bay slot and household food preferences',
        L.household,
        d(
          'No pickup window reserved|Reserve or move your weekly grocery pickup window in plain language.|Choose a window|tab:pantry',
        ),
        {
          actionId: 'beneficiaries.pantry.reserve_slot',
          authority: 'approve',
          documentTitle: 'Express Pantry Pickup Reservation and Bay Pass.pdf',
          documentClause: 'Updates Apple Wallet QR pass for dignified paper-free pickup.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'calendar' },
        },
      ),
      card(
        'ben-dietary-preferences',
        'Household dietary preferences',
        '2x1',
        'Halal, Kosher, vegetarian, allergy-safe, and infant needs saved',
        L.household,
        d(
          'No preferences saved|Save household dietary notes once so pantry boxes match your family.|Update preferences|tab:pantry',
        ),
        { authority: 'approve', defaultRelayTarget: 'nonprofit', stencil: { kind: 'figure' } },
      ),
      card(
        'ben-express-qr-pickup',
        'Apple Wallet Express Bay Pass',
        '2x1',
        'Paper-free QR scan at pickup with zero public intake line',
        L.household,
        d(
          'QR pass ready|Show your Wallet QR at Express Bay B for instant box handoff.|Open pantry|tab:pantry',
        ),
        { authority: 'auto', defaultRelayTarget: 'beneficiary', stencil: { kind: 'setup' } },
      ),
      card(
        'ben-nutrition-credits',
        'Fresh produce and market credits',
        '2x1',
        'Supplemental farmers-market and grocery allowance balance',
        L.pass,
        d(
          'No market credits|Seasonal produce credits from your sponsoring nonprofit show here.|Open benefits|tab:home',
        ),
        { authority: 'auto', defaultRelayTarget: 'beneficiary', stencil: { kind: 'goal' } },
      ),
    ]),
    room('programs', 'Family Services', 'Users', 'primary', 2, [
      card(
        'family-program-enrollment',
        'Family program enrollment',
        '2x1',
        'Tutoring, Reading Lab, and family workshop schedules',
        L.programs,
        d(
          'No enrolled sessions yet|Enroll household members in youth reading labs or family workshops.|Browse programs|tab:programs',
        ),
        {
          actionId: 'beneficiaries.programs.enroll',
          authority: 'approve',
          documentTitle: 'Family Program Enrollment and Schedule Confirmation.pdf',
          documentClause: 'Zero cross-household visibility; syncs reminders by text.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'roster' },
        },
      ),
      card(
        'ben-youth-reading-progress',
        'Youth Reading Lab milestones',
        '2x1',
        'Completed sessions and reading-level celebration badges',
        L.programs,
        d(
          'No reading logs yet|Reading Lab attendance and book milestones update after each session.|Open services|tab:programs',
        ),
        {
          authority: 'auto',
          defaultRelayTarget: 'beneficiary',
          stencil: { kind: 'chart', variant: 'spark' },
        },
      ),
      card(
        'ben-workshop-calendar',
        'Upcoming family workshops',
        '2x1',
        'Open childcare-supported evening and weekend workshops',
        L.programs,
        d(
          'No upcoming workshops|New financial wellness and career workshops appear here.|Open services|tab:programs',
        ),
        { authority: 'approve', defaultRelayTarget: 'nonprofit', stencil: { kind: 'calendar' } },
      ),
      benConnections2x1,
    ]),
    room('appointments', 'Appointments', 'Calendar', 'primary', 3, [
      card(
        'caseworker-appointments',
        'Caseworker appointment scheduling',
        '2x1',
        'Confidential check-ins with your coordinator',
        L.household,
        d(
          'No upcoming check-ins|Book or reschedule a confidential appointment with your caseworker.|Schedule check-in|tab:appointments',
        ),
        {
          actionId: 'beneficiaries.appointments.schedule',
          authority: 'approve',
          documentTitle: 'Confidential Coordinator Appointment Confirmation.pdf',
          documentClause: 'Reschedule anytime in iMessage or from this card.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'calendar' },
        },
      ),
      card(
        'ben-imessage-reschedule',
        'Text-to-reschedule and language support',
        '2x1',
        'Preferred language interpretation and 1-text time swaps',
        L.household,
        d(
          'Preferences ready|Reply in Spanish, Cantonese, Arabic, or English to move any slot.|Open appointments|tab:appointments',
        ),
        { authority: 'approve', defaultRelayTarget: 'nonprofit', stencil: { kind: 'setup' } },
      ),
      card(
        'ben-transit-voucher-ride',
        'Appointment transit pass support',
        '4x1',
        'BART and AC Transit fare credit unlocked on check-in days',
        L.pass,
        d(
          'No transit credit needed|Request round-trip transit credit for in-person appointments.|Open benefits|tab:home',
        ),
        { authority: 'approve', defaultRelayTarget: 'nonprofit', stencil: { kind: 'figure' } },
      ),
    ]),
    room('documents', 'Documents', 'FileText', 'primary', 4, [
      card(
        'household-document-vault',
        'Private household document vault',
        '2x2',
        'Encrypted verification letters and benefit approvals',
        L.household,
        d(
          'Vault is empty|Keep approval letters and verification files private under your control.|Open vault|tab:documents',
        ),
        {
          actionId: 'beneficiaries.documents.vault',
          authority: 'human_only',
          documentTitle: 'Private Household Document Vault Security Receipt.pdf',
          documentClause: 'Human-Only Sharing: Only you control who sees a household document.',
          defaultRelayTarget: 'nonprofit',
          stencil: { kind: 'figure' },
        },
      ),
      card(
        'ben-reusable-eligibility-proof',
        'Verify-once eligibility proofs',
        '2x1',
        'Residency and income letters reused without re-uploading',
        L.household,
        d(
          'No proofs stored|Verified proofs let you apply for seasonal aid in one tap.|Open vault|tab:documents',
        ),
        { authority: 'auto', defaultRelayTarget: 'beneficiary', stencil: { kind: 'checklist' } },
      ),
      card(
        'ben-sharing-consent-log',
        'Household sharing consent audit',
        '2x1',
        'Exact log of who accessed any shared verification letter',
        L.household,
        d(
          'Zero external shares|Nothing leaves your vault without your explicit Human-Only approval.|Open vault|tab:documents',
        ),
        { authority: 'human_only', defaultRelayTarget: 'beneficiary', stencil: { kind: 'feed' } },
      ),
    ]),
  ],
  moreRooms: [ROOMS_SETTINGS],
};
