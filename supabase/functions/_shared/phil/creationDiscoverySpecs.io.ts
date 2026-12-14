/**
 * Static intent patterns and facet catalogs for Adaptive Multi-Phase Creation Discovery.
 * Pure data only; no I/O, no `any`, no em dashes.
 */

export type CreationItemKind =
  | 'volunteer_opportunity'
  | 'event'
  | 'program'
  | 'grant_submission'
  | 'board_report'
  | 'grant_report'
  | 'filing_1099';

export interface CreationFacetSpec {
  readonly key: string;
  readonly label: string;
  readonly whyItMatters: string;
  readonly detector: RegExp;
}

export interface CreationItemSpec {
  readonly label: string;
  readonly targetCapability: string;
  readonly minFacetsToStage: number;
  readonly facets: readonly CreationFacetSpec[];
}

export const ITEM_INTENT_PATTERNS: ReadonlyArray<readonly [CreationItemKind, RegExp]> = [
  [
    'filing_1099',
    /\b(?:1099(?:s|-nec|-misc)?|file\s+(?:our\s+|the\s+)?1099s?|prepare\s+(?:our\s+|the\s+)?1099s?|contractor\s+tax\s+filings?|vendor\s+1099s?)\b/i,
  ],
  [
    'board_report',
    /\b(?:(?:create|draft|prepare|write|put\s+together|build|generate)\s+(?:a\s+|an\s+|our\s+|the\s+)?(?:q[1-4]\s+|monthly\s+|annual\s+)?board\s+(?:report|packet|package|brief)|board\s+report\s+for\s+(?:our|the)\s+meeting)\b/i,
  ],
  [
    'grant_report',
    /\b(?:(?:create|draft|prepare|write|put\s+together|submit|build)\s+(?:a\s+|an\s+|our\s+|the\s+)?(?:funder\s+|grant\s+|interim\s+|final\s+)?(?:progress\s+report|grant\s+report|funder\s+report))\b/i,
  ],
  [
    'grant_submission',
    /\b(?:(?:create|draft|prepare|start|write|submit|put\s+together)\s+(?:a\s+|an\s+|our\s+|the\s+)?(?:grant\s+(?:application|submission|proposal)|loi|letter\s+of\s+inquiry))\b/i,
  ],
  [
    'volunteer_opportunity',
    /\b(?:volunteer(?:ing)?\s+(?:opportunit(?:y|ies)|shifts?|roles?|sign[- ]?ups?|postings?|listings?|openings?|drives?)|(?:create|post|publish|add|set\s+up|schedule|launch|open|stage)\b[^.?!]{0,80}\bvolunteer(?:s|ing)?\b|(?:need|looking\s+for|recruit(?:ing)?)\s+(?:\d+\s+)?volunteers?\b)/i,
  ],
  [
    'event',
    /\b(?:(?:create|start|set\s*up|setup|spin\s*up|add|launch|plan|host|organize|draft)\s+(?:a\s+|an\s+|our\s+|the\s+)?(?:new\s+)?(?:event|gala|fundraiser\s+dinner|community\s+night|benefit\s+concert|auction|workshop\s+event))\b/i,
  ],
  [
    'program',
    /\b(?:(?:create|start|set\s*up|setup|spin\s*up|add|launch|make|build)\s+(?:a\s+|an\s+|our\s+|the\s+)?(?:new\s+)?(?:[a-z0-9\s&-]{0,35}?\s+)?programs?)\b/i,
  ],
];

export const FACETS_BY_ITEM: Readonly<Record<CreationItemKind, CreationItemSpec>> = {
  volunteer_opportunity: {
    label: 'Volunteer Opportunity',
    targetCapability: 'volunteer-opportunity-create',
    minFacetsToStage: 4,
    facets: [
      {
        key: 'role_and_duties',
        label: 'opportunity title, category, and concrete hands-on volunteer duties',
        whyItMatters:
          'tells prospective public volunteers what hands-on tasks they will perform on shift',
        detector:
          /\b(?:duties|tasks?|responsibilit(?:y|ies)|pack(?:ing)?|sort(?:ing)?|unload(?:ing)?|load(?:ing)?|distribut(?:e|ing)|hand(?:ing)?\s+out|serv(?:e|ing)|check[- ]?in|greet(?:ing)?|deliver(?:y|ing)|bag(?:ging)?|stock(?:ing)?|clean[- ]?up|set[- ]?up|prep(?:ping)?|tutor(?:ing)?|mentor(?:ing)?|canvass(?:ing)?)\b/i,
      },
      {
        key: 'date_and_shift_hours',
        label: 'date, start and end shift hours, and full-day vs. split shifts',
        whyItMatters:
          'anchors the public shift window (e.g. 8:00 AM - 5:00 PM or morning/afternoon split) and recurrence',
        detector:
          /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next\s+week|this\s+weekend|\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i,
      },
      {
        key: 'location_and_checkin',
        label: 'exact site/venue name and street address (or virtual format) plus check-in notes',
        whyItMatters:
          'gives public visitors a real street address, city/ZIP, or virtual link so they know where to show up',
        detector:
          /\b(?:virtual|remote|online|zoom|\d{2,5}\s+[a-z0-9.\s]{2,35}\b(?:st(?:reet)?|ave(?:nue)?|blvd|boulevard|rd|road|dr(?:ive)?|ln|lane|way|ct|court|pl(?:ace)?|pkwy)\b|located\s+at|street\s+address|check[- ]?in\s+at|meet\s+at|\b\d{5}(?:-\d{4})?\b)\b/i,
      },
      {
        key: 'capacity_and_requirements',
        label:
          'volunteer spot cap and Good-to-know requirements (lifting, closed-toe shoes, age, or skills)',
        whyItMatters:
          'sets open spots remaining and prepares volunteers for physical, attire, age, or screening expectations',
        detector:
          /\b(?:\d+\s*(?:people|volunteers?|spots?|openings?|helpers?)|(?:max(?:imum)?|cap|limit|up\s+to|need)\s+(?:of\s+)?\d+|closed[- ]?toe|lift(?:ing)?|\d+\s*lbs?|age\s+\d+|\d+\+|background\s+check|bilingual)\b/i,
      },
      {
        key: 'coordinator_publishing_and_outreach',
        label:
          'on-site coordinator contact, public /volunteer page publishing, and volunteer list outreach',
        whyItMatters:
          'publishes active on /volunteer/:orgRef with a named point of contact and notifies active volunteer_people',
        detector:
          /\b(?:coordinator|contact(?:\s+person|\s+email)?|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|volunteer\s+list|notify\s+(?:our\s+)?volunteers?|send\s+(?:it\s+)?out\s+to|publish\s+(?:live|active|public)|draft\s+only)\b/i,
      },
    ],
  },
  event: {
    label: 'Event',
    targetCapability: 'event-create',
    minFacetsToStage: 4,
    facets: [
      {
        key: 'concept_and_title',
        label: 'event name and core concept',
        whyItMatters: 'anchors the public page and invitation narrative',
        detector:
          /\b(?:called|named|titled|gala|clinic|dinner|concert|showcase|summit|open\s+house|luncheon|drive|festival)\b|["“”'][^"“”']{3,60}["“”']/i,
      },
      {
        key: 'audience_and_stakeholders',
        label:
          'who the event is for (donors, families, corporate sponsors, volunteers, or general public)',
        whyItMatters: 'determines tone, outreach list, and which stakeholder portals see the event',
        detector:
          /\b(?:donors?|families|parents|youth|students|volunteers?|board|sponsors?|corporate|general\s+public|community\s+members|attendees|guests)\b/i,
      },
      {
        key: 'date_and_timing',
        label: 'specific date and start/end time (or preferred day and time window)',
        whyItMatters: 'sets the calendar anchor, RSVP invite times, and volunteer shift windows',
        detector:
          /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|evening|morning|afternoon|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}|\d{1,2}(?::\d{2})?\s*(?:am|pm)|next\s+month|this\s+fall|this\s+spring)\b/i,
      },
      {
        key: 'venue_and_format',
        label: 'venue, city/location, or format (in-person, outdoor, virtual, hybrid)',
        whyItMatters: 'drives capacity, accessibility, and Discovery Map pin placement',
        detector:
          /\b(?:in-?person|indoors?|outdoors?|virtual|zoom|online|hybrid|at\s+the|hall|center|park|school|auditorium|downtown|venue|city|oakland|fremont|los\s+angeles|san\s+francisco|sacramento|room)\b/i,
      },
      {
        key: 'admission_and_revenue_model',
        label:
          'admission model (free RSVP, paid tickets, suggested donation, or corporate table sponsorships)',
        whyItMatters:
          'governs ASC 958 contribution vs. exchange revenue and tax receipt quid-pro-quo rules',
        detector:
          /\b(?:free|rsvp|no\s+cost|paid|tickets?|ticketed|suggested\s+donation|sponsorships?|tables?|\$\d+)\b/i,
      },
      {
        key: 'capacity_and_logistics',
        label: 'expected headcount/capacity, volunteer or setup needs, and budget/refreshments',
        whyItMatters: 'sizes the venue, volunteer shift roster, catering, and event budget',
        detector:
          /\b(?:\d+\s*(?:guests?|people|attendees?|volunteers?|seats?|tables?|spots?|capacity)|capacity|headcount|catering|food|refreshments?|budget|setup|chairs?|av\b|sound)\b/i,
      },
    ],
  },
  program: {
    label: 'Program',
    targetCapability: 'program-create',
    minFacetsToStage: 4,
    facets: [
      {
        key: 'program_name_and_mission',
        label: 'program name and core service delivery',
        whyItMatters: 'identifies the program across grants, budgets, and functional expenses',
        detector:
          /\b(?:called|named|titled|pantry|clinic|mentorship|residency|tutoring|choir|shelter|fellowship|workforce|academy|lab)\b|["“”'][^"“”']{3,60}["“”']/i,
      },
      {
        key: 'beneficiary_and_geography',
        label: 'who the program serves (target population and community/geography)',
        whyItMatters: 'grounds grant narratives and the Beneficiary Community Portal directory',
        detector:
          /\b(?:youth|students|families|seniors|veterans|survivors|households|residents|children|immigrants|unhoused|artists|county|city|neighborhood|community)\b/i,
      },
      {
        key: 'cadence_and_delivery',
        label: 'operating cadence (daily, weekly, bi-weekly, monthly, seasonal, or year-round)',
        whyItMatters: 'sets outcome tracking rhythm and staffing schedule',
        detector:
          /\b(?:daily|weekly|bi-?weekly|monthly|quarterly|year-?round|annual|seasonal|summer|after-?school|every\s+week|every\s+month)\b/i,
      },
      {
        key: 'outcome_target_kpi',
        label:
          'measurable outcome target (how many people, households, or milestones you aim to reach)',
        whyItMatters: 'links program delivery to funder progress reports and cost-per-outcome math',
        detector:
          /\b(?:\d+\s+(?:households|families|youth|students|participants|clients|meals|sessions|hours|graduates|people)|aiming\s+for|target\s+of|goal\s+of|serve\s+\d+)\b/i,
      },
      {
        key: 'funding_and_visibility',
        label:
          'how it is funded (restricted grant vs. general operating) and whether to publish it to the public portal',
        whyItMatters:
          'connects the program to ASC 958 restricted funds and external stakeholder visibility',
        detector:
          /\b(?:grant|funded\s+by|unrestricted|general\s+operating|budget\s+of|\$\d+|public|private|publish|foundation)\b/i,
      },
    ],
  },
  grant_submission: {
    label: 'Grant Submission',
    targetCapability: 'grant_draft',
    minFacetsToStage: 4,
    facets: [
      {
        key: 'funder_and_opportunity',
        label: 'target foundation, government agency, or grant opportunity',
        whyItMatters:
          'identifies the NOFO requirements, 5% payout or 2 CFR 200 rules, and deadline',
        detector:
          /\b(?:foundation|fund|trust|endowment|council|department|agency|grant\s+for|apply\s+to|weingart|packard|irvine|cal\s+arts|federal|state|city\s+grant)\b/i,
      },
      {
        key: 'anchored_program',
        label: 'which specific program(s) and measurable outcomes the grant will fund',
        whyItMatters: 'binds the proposal narrative to real cited workspace programs and KPIs',
        detector:
          /\b(?:program|project|initiative|general\s+operating|core\s+support|capacity\s+building|residency|pantry|clinic|mentorship|choir|cohort)\b/i,
      },
      {
        key: 'requested_amount_and_period',
        label: 'target request amount (USD) and grant period',
        whyItMatters: 'ensures the ask matches the funder award band and program budget gap',
        detector: /\b(?:\$\d[\d,]*|\d+\s*k\b|\d+\s*(?:year|month)|fy\s*\d{2,4}|202\d)\b/i,
      },
      {
        key: 'named_human_approver',
        label: 'who on your leadership/board team will review and approve the final submission',
        whyItMatters: 'every external grant submission requires a named human approver',
        detector:
          /\b(?:approv(?:e|er|ed\s+by)|sign\s+off|executive\s+director|board\s+chair|development\s+director|review(?:ed)?\s+by)\b/i,
      },
    ],
  },
  board_report: {
    label: 'Board Report',
    targetCapability: 'board_report',
    minFacetsToStage: 3,
    facets: [
      {
        key: 'reporting_window_and_meeting',
        label: 'reporting period (e.g., Q3, YTD, monthly) and upcoming board meeting date',
        whyItMatters: 'scopes the financial ledger and outcome queries to the exact window',
        detector:
          /\b(?:q[1-4]|quarter|monthly|ytd|year-to-date|annual|fiscal\s+year|fy\s*\d{2,4}|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|meeting\s+on|next\s+week)\b/i,
      },
      {
        key: 'financial_focus',
        label:
          'key financial focus (unrestricted cash runway, restricted grant burn, or untagged expenses)',
        whyItMatters: 'grounds the fiduciary Duty of Care money section in ASC 958 truths',
        detector:
          /\b(?:cash|runway|burn|budget|variance|restricted|unrestricted|deficit|surplus|untagged|overhead|990|audit|finances?)\b/i,
      },
      {
        key: 'program_highlights_and_risks',
        label: 'program wins and any underperforming or at-risk areas to surface for the board',
        whyItMatters: 'pairs financial burn with mission outcomes and strategic trade-offs',
        detector:
          /\b(?:programs?|outcomes?|impact|risks?|challenges?|cut\s+back|expand|waitlist|milestones?|wins?)\b/i,
      },
      {
        key: 'board_decisions_and_asks',
        label:
          'specific governance votes, resolutions, or fundraising introductions needed from the board',
        whyItMatters:
          'turns the board report from a passive readout into an actionable governance packet',
        detector:
          /\b(?:vote|approve|approval|resolution|decision|sign-?off|intros?|introductions?|give-get|fundraising\s+ask|policy)\b/i,
      },
    ],
  },
  grant_report: {
    label: 'Grant Progress Report',
    targetCapability: 'progress_report',
    minFacetsToStage: 3,
    facets: [
      {
        key: 'award_and_funder',
        label: 'which active grant award and funder this report is for',
        whyItMatters:
          'binds the report to the specific grant agreement obligations and restricted fund',
        detector:
          /\b(?:foundation|grant|award|funder|weingart|packard|irvine|arts\s+council|federal|state|contract|g-\d+)\b/i,
      },
      {
        key: 'reporting_period_and_type',
        label: 'whether this is an interim or final report and the reporting period dates',
        whyItMatters: 'separates current-period deliverables from cumulative grant-to-date totals',
        detector:
          /\b(?:interim|final|quarterly|semi-?annual|annual|q[1-4]|period| through |from\s+\w+\s+to)\b/i,
      },
      {
        key: 'outcomes_and_spend_variance',
        label:
          'progress against promised KPIs and whether grant spend is on track or needs a variance note',
        whyItMatters:
          'funders require honest target-vs-actual outcomes and ASC 958 spend reconciliation',
        detector:
          /\b(?:outcomes?|metrics?|kpis?|served|reached|spent|drawdown|remaining\s+balance|underspent|variance|on\s+track)\b/i,
      },
      {
        key: 'challenges_and_next_steps',
        label:
          'any operational challenges, budget modification requests, or next-period milestones',
        whyItMatters: 'completes the 4-section progress report contract without invented claims',
        detector:
          /\b(?:challenges?|delays?|obstacles?|pivot|next\s+quarter|next\s+period|upcoming|milestones?|no\s+challenges)\b/i,
      },
    ],
  },
  filing_1099: {
    label: '1099 Contractor Filing Package',
    targetCapability: 'sid-vendor-add',
    minFacetsToStage: 3,
    facets: [
      {
        key: 'tax_year_and_contractors',
        label: 'tax year and which independent contractors or vendors paid >= $600 are in scope',
        whyItMatters:
          'IRS Form 1099-NEC applies to nonemployee service payments >= $600 in the calendar year',
        detector:
          /\b(?:202\d|tax\s+year|contractors?|vendors?|freelancers?|consultants?|teaching\s+artists?|clinicians?|attorneys?|\$\d[\d,]*)\b/i,
      },
      {
        key: 'w9_and_entity_classification',
        label:
          'whether W-9s (TIN/EIN, entity type: sole prop/LLC vs. C-Corp/S-Corp, address) are on file',
        whyItMatters:
          'corporations are generally exempt from 1099-NEC except for legal and medical payments',
        detector:
          /\b(?:w-?9|tin|ein|ssn|llc|sole\s+prop|individual|corp(?:oration)?|legal|medical|address)\b/i,
      },
      {
        key: 'box_type_and_payment_method',
        label:
          'nature of payments (Box 1 nonemployee services vs. 1099-MISC rent) and excluding credit-card/1099-K payments',
        whyItMatters:
          'payments made via credit card or third-party network (1099-K) are excluded from 1099-NEC to prevent double reporting',
        detector:
          /\b(?:1099-nec|1099-misc|services?|rent|ach|check|wire|credit\s+card|stripe|paypal|box\s*1)\b/i,
      },
    ],
  },
};
