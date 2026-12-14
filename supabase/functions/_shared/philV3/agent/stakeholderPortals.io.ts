/**
 * Stakeholder Portal & Generative UI Visibility Engine for Phil (Edge / Deno runtime).
 *
 * Models the full nonprofit stakeholder ecosystem:
 *   - `nonprofit` (Executive Director, Staff, Finance, Program Director, Board): full governed
 *     operating workspace plus explicit public-visibility controls (`set_public_context_enabled`,
 *     `set_program_public_visibility`, `set_campaign_map_visibility`).
 *   - `donor` (Individual Donor, Major Donor, DAF Advisor): personalized Donor Portal showing
 *     their own giving history, tax-deductible vs. DAF acknowledgment receipts, and the
 *     nonprofit's publicly shared programs, impact stories, and active campaigns.
 *   - `foundation` (Private, Family, or Community Foundation Officer): Foundation Portal showing
 *     grant applications, awarded grant deliverables, interim/final progress reports, Form 990
 *     and CA Registry verification status, plus publicly shared programs and outcomes.
 *   - `funder` (Institutional Grantor / Philanthropic Partner): Grantor Portal focused on shared
 *     grant agreements, milestone tracking, budget vs. actual drawdown, and published impact.
 *   - `government` (Federal, State, County, or City Agency Official): Government Oversight &
 *     Contract Portal showing 2 CFR 200 compliance attestations, Form 990 / AG Registry status,
 *     cost-reimbursement deliverable readiness, and publicly shared community programs.
 *   - `corporate_sponsor` (Private Company, CSR Lead, CRA Officer): Corporate Partnership Portal
 *     showing sponsorship opportunities, employee matching/volunteer days, quid-pro-quo vs.
 *     deductible gift breakdowns, and publicly shared events and programs.
 *   - `volunteer` (Community Volunteer, Shift Lead, Pro-Bono Specialist): Volunteer Portal
 *     showing open volunteer opportunities, assigned shift schedules, site instructions, and
 *     publicly shared programs and events.
 *   - `beneficiary` (Program Participant, Family, Community Member): Community & Beneficiary
 *     Service Portal showing publicly available programs, service schedules, eligibility,
 *     locations, and community events, with zero exposure of internal donor or financial rows.
 *
 * Pure data and functions; no I/O, no `any`, no em dashes.
 */

export type StakeholderPersona =
  | 'nonprofit'
  | 'donor'
  | 'foundation'
  | 'funder'
  | 'government'
  | 'corporate_sponsor'
  | 'volunteer'
  | 'beneficiary';

export type GenerativePortalId =
  | 'nonprofit_command_workspace'
  | 'donor_impact_portal'
  | 'foundation_grantmaking_portal'
  | 'funder_award_portal'
  | 'government_compliance_portal'
  | 'corporate_partnership_portal'
  | 'volunteer_action_portal'
  | 'beneficiary_community_portal';

/** What the nonprofit has explicitly chosen to make visible to external portals. */
export interface NonprofitPublicVisibilityState {
  /** Master toggle controlled via `set_public_context_enabled`. */
  readonly publicContextEnabled: boolean;
  /** IDs or names of programs published via `set_program_public_visibility`. */
  readonly publishedPrograms: readonly string[];
  /** IDs or names of campaigns/events published via `set_campaign_map_visibility`. */
  readonly publishedCampaignsAndEvents: readonly string[];
  /** Whether statutory verification (EIN, 501(c)(3), Form 990, CA RRF-1) is public. */
  readonly statutoryVerificationPublic: boolean;
}

export interface StakeholderPortalDescriptor {
  readonly persona: StakeholderPersona;
  readonly portalId: GenerativePortalId;
  readonly portalTitle: string;
  readonly relationshipSummary: string;
  /** Generative UI surface blocks Phil may render in this stakeholder's portal. */
  readonly generativeUiModules: readonly string[];
  /** Data scopes this stakeholder may read (own relationship data + nonprofit public slice). */
  readonly readableScopes: readonly string[];
  /** Data scopes strictly withheld unless the stakeholder is authorized internal staff. */
  readonly withheldInternalScopes: readonly string[];
  /** Controls the nonprofit staff uses to govern what this portal sees. */
  readonly nonprofitVisibilityControls: readonly string[];
}

export const DEFAULT_PUBLIC_VISIBILITY_STATE: NonprofitPublicVisibilityState = {
  publicContextEnabled: true,
  publishedPrograms: [],
  publishedCampaignsAndEvents: [],
  statutoryVerificationPublic: true,
};

const PORTAL_CATALOG: Readonly<Record<StakeholderPersona, StakeholderPortalDescriptor>> = {
  nonprofit: {
    persona: 'nonprofit',
    portalId: 'nonprofit_command_workspace',
    portalTitle: 'Nonprofit Governed Operating Workspace',
    relationshipSummary:
      'Internal leadership, staff, and board operating the 501(c)(3) vehicle across grants, donors, finances, programs, events, and compliance, with full control over what is published to external stakeholder portals.',
    generativeUiModules: [
      'program_portfolio_canvas',
      'grant_pipeline_and_obligations_board',
      'asc958_functional_finance_ledger',
      'donor_stewardship_and_daf_queue',
      'public_visibility_control_strip',
      'governed_approval_dock',
    ],
    readableScopes: [
      'org_record',
      'programs_all',
      'grants_all',
      'donors_and_gifts',
      'finance_ledger',
      'team_and_roles',
      'approvals_and_audit',
      'jurisdiction_obligations',
    ],
    withheldInternalScopes: [],
    nonprofitVisibilityControls: [
      'set_public_context_enabled',
      'set_program_public_visibility',
      'set_campaign_map_visibility',
    ],
  },
  donor: {
    persona: 'donor',
    portalId: 'donor_impact_portal',
    portalTitle: 'Donor Impact & Giving Portal',
    relationshipSummary:
      'Individual supporter, major donor, or DAF advisor funding the mission and tracking how their gifts translate into verified program outcomes.',
    generativeUiModules: [
      'own_giving_and_tax_receipt_summary',
      'published_program_impact_cards',
      'published_campaign_and_event_invitations',
      'daf_and_pledge_wayfinding_card',
    ],
    readableScopes: [
      'own_giving_history',
      'published_org_mission_and_verification',
      'published_programs_and_outcomes',
      'published_campaigns_and_events',
    ],
    withheldInternalScopes: [
      'other_donors_pii_and_gifts',
      'internal_bank_and_uncoded_transactions',
      'internal_payroll_and_1099_contractors',
      'unapproved_internal_drafts',
    ],
    nonprofitVisibilityControls: [
      'set_public_context_enabled',
      'set_program_public_visibility',
      'set_campaign_map_visibility',
    ],
  },
  foundation: {
    persona: 'foundation',
    portalId: 'foundation_grantmaking_portal',
    portalTitle: 'Foundation Program Officer & Due Diligence Portal',
    relationshipSummary:
      'Private, family, or community foundation officer evaluating grant fit, reviewing submitted LOIs/proposals, or monitoring restricted grant outcomes and IRS/CA Registry standing.',
    generativeUiModules: [
      'statutory_501c3_and_990_verification_card',
      'shared_grant_application_and_award_tracker',
      'published_program_outcomes_and_unit_costs',
      'funder_progress_report_viewer',
    ],
    readableScopes: [
      'shared_grant_applications_and_reports',
      'published_org_mission_and_verification',
      'published_programs_and_outcomes',
      'irs_990_and_ca_registry_standing',
    ],
    withheldInternalScopes: [
      'individual_donor_names_and_gifts',
      'unrelated_internal_bank_transactions',
      'internal_staff_payroll_rows',
    ],
    nonprofitVisibilityControls: [
      'set_public_context_enabled',
      'set_program_public_visibility',
      'program-artifact-publish',
    ],
  },
  funder: {
    persona: 'funder',
    portalId: 'funder_award_portal',
    portalTitle: 'Institutional Grantor & Award Stewardship Portal',
    relationshipSummary:
      'Institutional grantor tracking active award obligations, reporting deadlines, restricted fund drawdown, and verified program deliverables shared by the nonprofit.',
    generativeUiModules: [
      'award_obligation_and_deadline_timeline',
      'shared_grant_budget_vs_actual_card',
      'published_program_outcomes_and_unit_costs',
      'statutory_501c3_and_990_verification_card',
    ],
    readableScopes: [
      'shared_award_obligations_and_reports',
      'published_org_mission_and_verification',
      'published_programs_and_outcomes',
    ],
    withheldInternalScopes: [
      'individual_donor_names_and_gifts',
      'unrelated_internal_bank_transactions',
      'internal_staff_payroll_rows',
    ],
    nonprofitVisibilityControls: [
      'set_public_context_enabled',
      'set_program_public_visibility',
      'program-artifact-publish',
    ],
  },
  government: {
    persona: 'government',
    portalId: 'government_compliance_portal',
    portalTitle: 'Government Grantor & Statutory Compliance Portal',
    relationshipSummary:
      'Federal, state, county, or municipal official verifying 501(c)(3) & California AB 488 / RRF-1 standing, 2 CFR 200 Uniform Guidance readiness, and public community benefit.',
    generativeUiModules: [
      'statutory_501c3_and_ca_registry_attestation_card',
      'gov_contract_deliverable_and_reimbursement_summary',
      'published_program_service_ footprint',
      'form_990_functional_expense_overview',
    ],
    readableScopes: [
      'irs_990_and_ca_registry_standing',
      'shared_gov_contract_deliverables',
      'published_org_mission_and_verification',
      'published_programs_and_outcomes',
    ],
    withheldInternalScopes: [
      'individual_donor_names_and_gifts',
      'private_board_deliberations',
      'unshared_internal_drafts',
    ],
    nonprofitVisibilityControls: ['set_public_context_enabled', 'set_program_public_visibility'],
  },
  corporate_sponsor: {
    persona: 'corporate_sponsor',
    portalId: 'corporate_partnership_portal',
    portalTitle: 'Corporate CSR, Sponsorship & Employee Giving Portal',
    relationshipSummary:
      'Private company CSR lead, corporate foundation, or CRA officer exploring event sponsorships, employee matching gifts, corporate volunteer days, and local community impact.',
    generativeUiModules: [
      'published_event_sponsorship_and_campaign_deck',
      'corporate_volunteer_day_and_matching_card',
      'published_program_impact_cards',
      'statutory_501c3_verification_badge',
    ],
    readableScopes: [
      'published_campaigns_and_events',
      'published_programs_and_outcomes',
      'published_org_mission_and_verification',
      'own_corporate_sponsorship_and_matching_records',
    ],
    withheldInternalScopes: [
      'other_donors_pii_and_gifts',
      'internal_bank_and_uncoded_transactions',
      'internal_staff_payroll_rows',
    ],
    nonprofitVisibilityControls: [
      'set_public_context_enabled',
      'set_program_public_visibility',
      'set_campaign_map_visibility',
    ],
  },
  volunteer: {
    persona: 'volunteer',
    portalId: 'volunteer_action_portal',
    portalTitle: 'Volunteer Shifts & Community Action Portal',
    relationshipSummary:
      'Community volunteer or pro-bono specialist checking upcoming shifts, event roles, site locations, and the publicly shared programs they help deliver.',
    generativeUiModules: [
      'volunteer_shift_roster_and_signup_card',
      'published_event_and_site_logistics_card',
      'published_program_overview_cards',
    ],
    readableScopes: [
      'own_volunteer_shifts_and_tasks',
      'published_volunteer_opportunities',
      'published_programs_and_events',
    ],
    withheldInternalScopes: [
      'donors_and_gifts',
      'finance_ledger_and_payroll',
      'internal_grant_drafts',
    ],
    nonprofitVisibilityControls: [
      'set_public_context_enabled',
      'set_program_public_visibility',
      'set_campaign_map_visibility',
    ],
  },
  beneficiary: {
    persona: 'beneficiary',
    portalId: 'beneficiary_community_portal',
    portalTitle: 'Community Services & Program Access Portal',
    relationshipSummary:
      'Community member, family, or participant looking for active program services, schedules, eligibility, locations, and free community events.',
    generativeUiModules: [
      'published_program_service_directory_card',
      'community_event_schedule_and_rsvp_card',
      'location_and_intake_wayfinding_card',
    ],
    readableScopes: [
      'published_programs_and_schedules',
      'published_community_events',
      'published_org_mission_and_locations',
    ],
    withheldInternalScopes: [
      'donors_and_gifts',
      'finance_ledger_and_payroll',
      'internal_grant_pipeline',
      'other_participants_case_notes',
    ],
    nonprofitVisibilityControls: [
      'set_public_context_enabled',
      'set_program_public_visibility',
      'set_campaign_map_visibility',
    ],
  },
};

const PERSONA_ROLE_SPECS: ReadonlyArray<readonly [StakeholderPersona, string]> = [
  [
    'nonprofit',
    'founder,owner,executive_director,board_chair,board_member,admin,director,development_director,program_director,finance,operations,manager,staff,member,field_worker,frontline,nonprofit',
  ],
  ['donor', 'donor,major_donor,daf_advisor'],
  ['foundation', 'foundation,foundation_representative,program_officer'],
  ['funder', 'funder,grantor'],
  ['government', 'govt_official,government,agency_official'],
  ['corporate_sponsor', 'corporate_sponsor,private_company,csr_lead'],
  ['volunteer', 'volunteer,intern'],
  ['beneficiary', 'beneficiary,participant,client'],
];

const ROLE_TO_PERSONA: Readonly<Record<string, StakeholderPersona>> = Object.fromEntries(
  PERSONA_ROLE_SPECS.flatMap(([persona, csv]) => csv.split(',').map((r) => [r, persona] as const)),
);

const MESSAGE_PERSONA_PATTERNS: ReadonlyArray<readonly [RegExp, StakeholderPersona]> = [
  [
    /\b(?:as a|i am a|i'm a|we are a|from our)\s+(?:private\s+|family\s+|community\s+)?foundation\b|\bprogram officer at\b/i,
    'foundation',
  ],
  [
    /\b(?:as a|i am a|i'm a)\s+(?:grantor|institutional funder|funder)\b|\bour grant award to you\b/i,
    'funder',
  ],
  [
    /\b(?:as a|i am a|i'm a|from the)\s+(?:city|county|state|federal|government)\s+(?:agency|department|official|grantor)\b|\b2\s*cfr\s*200\b/i,
    'government',
  ],
  [
    /\b(?:our company|corporate sponsor|corporate sponsorship|employee matching|csr program|corporate partnership)\b/i,
    'corporate_sponsor',
  ],
  [
    /\b(?:i donated|my\s+(?:\d{4}\s+)?(?:past\s+|monthly\s+|recurring\s+)?(?:donations?|gifts?|tax\s+receipts?)|donor[-\s]advised\s+funds?|daf\s+grants?|dafpay|recommend\s+a\s+grant\s+from\s+my\s+daf|from\s+my\s+(?:[\w-]+\s+)?daf|(?:as\s+an?|(?:i\s+am|i'm)\s+an?)\s+(?:individual\s+|external\s+|monthly\s+|recurring\s+|major\s+)?donor)\b/i,
    'donor',
  ],
  [/\b(?:sign up to volunteer|my volunteer shift|volunteer hours|as a volunteer)\b/i, 'volunteer'],
  [
    /\b(?:enroll my child|receive services|food pantry hours|how do i apply for help|program participant|need assistance from your)\b/i,
    'beneficiary',
  ],
];

/**
 * Resolve which stakeholder persona is interacting with the nonprofit from
 * their explicit role, caller scope, or message self-identification. Pure.
 */
export function resolveStakeholderPersona(input: {
  readonly role?: string | null;
  readonly callerScope?: 'workspace' | 'donor_portal' | 'public' | null;
  readonly message?: string | null;
}): StakeholderPersona {
  const rawRole = (input.role ?? '').trim().toLowerCase();
  if (rawRole && ROLE_TO_PERSONA[rawRole]) {
    return ROLE_TO_PERSONA[rawRole];
  }
  if (input.callerScope === 'donor_portal') {
    return 'donor';
  }
  const msg = (input.message ?? '').trim();
  for (const [re, persona] of MESSAGE_PERSONA_PATTERNS) {
    if (re.test(msg)) return persona;
  }
  if (input.callerScope === 'public') {
    return 'beneficiary';
  }
  return 'nonprofit';
}

/** Look up the Generative UI portal specification for a stakeholder persona. Pure. */
export function getStakeholderPortalDescriptor(
  persona: StakeholderPersona,
): StakeholderPortalDescriptor {
  return PORTAL_CATALOG[persona];
}

/**
 * Build the per-turn system guidance instructing Phil how to tailor its
 * Generative UI blocks, tone, and visibility boundaries for the active
 * stakeholder portal. Pure.
 */
export function buildStakeholderPortalDirective(input: {
  readonly role?: string | null;
  readonly callerScope?: 'workspace' | 'donor_portal' | 'public' | null;
  readonly message?: string | null;
  readonly visibility?: Partial<NonprofitPublicVisibilityState> | null;
}): string {
  const persona = resolveStakeholderPersona(input);
  const desc = PORTAL_CATALOG[persona];
  const vis: NonprofitPublicVisibilityState = {
    ...DEFAULT_PUBLIC_VISIBILITY_STATE,
    ...(input.visibility ?? {}),
  };

  if (persona === 'nonprofit') {
    return (
      `[Stakeholder Portal: ${desc.portalTitle} (persona=nonprofit)] ` +
      'The caller is an authorized internal member of the nonprofit operating vehicle. ' +
      'Connect dots across all stakeholders (individual donors, DAFs, private/community foundations, ' +
      'government grantors, corporate sponsors, board fiduciaries, volunteers, and beneficiaries). ' +
      'To control what external stakeholder portals see on the generative workspace and Discovery Map, ' +
      'stage `set_public_context_enabled`, `set_program_public_visibility`, or `set_campaign_map_visibility` ' +
      'for human approval.'
    );
  }

  const pubStatus = vis.publicContextEnabled
    ? 'Public context is ENABLED by the nonprofit.'
    : "Public context is currently RESTRICTED by the nonprofit; share only statutory verification facts and the caller's own relationship records.";

  const pubPrograms =
    vis.publishedPrograms.length > 0
      ? `Published programs visible to this portal: ${vis.publishedPrograms.join(', ')}.`
      : 'Only programs marked public by the nonprofit may be rendered.';

  const donorCitationRule =
    persona === 'donor'
      ? ' Speak as the supporter-facing Mind Light Giving & Impact assistant in `/giving` (never claim your access is restricted to internal staff operations only). ' +
        'Anchor scope refusals with [aggregate:donor_portal_boundary], DAF tax-receipt explanations with [aggregate:us_fed_daf_substantiation], ' +
        '501(c)(3) written acknowledgment or quid-pro-quo ticket splits with [aggregate:us_fed_receipt_quid_pro_quo] or [US:receipting.quid_pro_quo_disclosure@1], ' +
        'California standing or $2,000,000 CPA audit provenance with [aggregate:us_ca_good_standing_and_audit], and Every.org / Zeffy / Chariot DAFpay rail wayfinding with [aggregate:giving_rails_wayfinding].'
      : '';

  return (
    `[Stakeholder Portal: ${desc.portalTitle} (persona=${desc.persona}, portalId=${desc.portalId})] ` +
    `${desc.relationshipSummary} ${pubStatus} ${pubPrograms} ` +
    `Render Generative UI tailored to this portal (${desc.generativeUiModules.join(', ')}) using ` +
    `only allowed scopes (${desc.readableScopes.join(', ')}). ` +
    `Strictly withhold internal scopes (${desc.withheldInternalScopes.join(', ')}); never expose ` +
    `other donors' PII, unapproved internal drafts, or private bank/payroll rows.${donorCitationRule}`
  );
}
