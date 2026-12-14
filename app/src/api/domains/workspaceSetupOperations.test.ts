import { describe, expect, it } from 'vitest';
import {
  matchingOperationsPrograms,
  orgIdentitySignalsPhysicalGoods,
  orgMovesPhysicalGoods,
  programSignalsPhysicalGoods,
  resolveOperationsAnswer,
  OPERATIONS_SORT_INDEX,
  OPERATIONS_STEP_KEY,
  type OperationsOrgSignal,
  type OperationsProgramSignal,
} from './workspaceSetupOperations';

/**
 * Fixtures are the REAL program rows from live prod, read 2026-08-06, verbatim
 * including descriptions. That matters: the whole shape of the predicate is
 * driven by one real description, and a paraphrased fixture would not catch a
 * regression that reintroduces description-scanning on broad terms.
 */

const LA_REGIONAL_FOOD_BANK: OperationsProgramSignal[] = [
  {
    name: 'CalFresh Outreach and Enrollment',
    category: 'Benefits Access',
    description:
      'Application assistance and eligibility screening so households can access CalFresh benefits. Illustrative seed figures.',
  },
  {
    name: 'Mobile Food Pantry',
    category: 'Food Security',
    description:
      'Direct distribution from trucks to neighborhoods with limited pantry access, scheduled on a recurring route. Illustrative seed figures.',
  },
  {
    name: 'Partner Agency Distribution',
    category: 'Food Security',
    description:
      'Sources and distributes food through a network of community partner agencies across Los Angeles County: pantries, shelters, and congregate meal sites. Illustrative seed figures.',
  },
  {
    name: 'Senior Brown Bag',
    category: 'Senior Services',
    description:
      'Monthly groceries for low-income adults 60 and over, distributed at senior centers and residential sites. Illustrative seed figures.',
  },
];

const STARS: OperationsProgramSignal[] = [
  {
    name: 'After School',
    category: 'Education',
    description:
      'After-school programs for elementary, middle, and high school students in the Pasadena area. K-5 at 393 N Lake Ave; middle & high at 1480 E Washington Blvd.',
  },
  {
    name: 'College Support',
    category: 'Education',
    description:
      "Builds and strengthens students' support systems and prepares them for post-secondary success, starting as early as Kindergarten. 28 students awarded scholarships in 2024.",
  },
  {
    name: 'Counseling',
    category: 'Health & Wellness',
    description:
      'Low-cost counseling for the mental wellbeing of local families, offered in both Spanish and English. Low-cost counseling program launched in 2024.',
  },
  {
    name: 'Mentoring',
    category: 'Youth Mentoring',
    description:
      'Group, site-based, and one-on-one mentoring that fosters nurturing, meaningful relationships with students. 200 group mentoring hours in 2024.',
  },
  {
    name: 'Summer Enrichment',
    category: 'Education',
    description:
      'Enriching summer activities for students of all ages, plus a summer “SKILLZ” school for incoming 8th and 9th graders.',
  },
  {
    // The load-bearing fixture. An education org whose description says
    // "food programs", "food distributed" and "meals".
    name: 'Wellness',
    category: 'Health & Wellness',
    description:
      'Spiritual and personal development, exercise, and food programs. In 2024: 35,100 lbs of food distributed and 7,240 balanced meals & snacks for students.',
  },
];

const DEMO_ORG: OperationsProgramSignal[] = [
  {
    name: '[Synthetic Profile] Narrative Corpus - Website Import',
    category: 'Admin',
    description: '[Synthetic Profile] Composed website narratives and org history.',
  },
  {
    name: 'Boyle Heights Youth Academy',
    category: 'Education',
    description: 'Intensive after-school mentorship, tutoring, and college-prep cohort support.',
  },
  {
    name: 'Job Readiness Training',
    category: 'workforce',
    description:
      'An eight-week cohort in resume building, interview practice, and digital skills for job seekers.',
  },
  {
    name: 'Outdoor Leadership Retreats',
    category: 'Youth Development',
    description: 'Wilderness trips and environmental leadership retreats for low-income youth.',
  },
  {
    name: 'River Watershed Cleanup',
    category: 'Environment',
    description:
      'Regular community-led cleanups along the Los Angeles River watershed, focusing on plastic pollution reduction and habitat restoration.',
  },
  {
    name: 'Urban Canopy & Forestry Initiative',
    category: 'Environment',
    description: 'Urban tree canopy restoration and urban planting programs led by high-schoolers.',
  },
  {
    // The reason `mobile` is not a keyword.
    name: 'Watts Mobile Health Clinic',
    category: 'Health',
    description:
      'Mobile screening clinic providing physicals, immunizations, and preventive mental health triage directly to program sites in Watts.',
  },
  {
    name: 'Youth Mentorship Program',
    category: 'education',
    description: 'One-on-one mentorship pairing local youth with vetted adult mentors.',
  },
];

/** All Peoples Community Center has zero programs on live prod. */
const ALL_PEOPLES: OperationsProgramSignal[] = [];

/**
 * The org-identity rows, also verbatim from live prod 2026-08-06. Note that
 * every one of these has a NULL `ntee_code`, and that the two food banks sit in
 * different `nonprofits.category` buckets ("Community Services" and "General"),
 * which is why classification is not consulted at all.
 */
const ORG: Record<string, OperationsOrgSignal> = {
  allPeoples: {
    name: 'All Peoples Community Center',
    mission_statement: null,
    description:
      'All Peoples Community Center is a community-focused nonprofit providing human services, education support, and empowerment programs for families in Los Angeles.',
  },
  demo: {
    name: 'Mind Light Demo Nonprofit',
    mission_statement:
      'Equip under-resourced communities with the education, health, and stewardship infrastructure to thrive across generations.',
    description:
      'Demo nonprofit used to exercise Phil workflows. Updated via new onboarding pipeline for testing map, locations, category accuracy.',
  },
  stars: {
    name: 'Stars',
    mission_statement:
      'Stars is a community that affirms, equips and emboldens young people to pursue a life of purpose, service and meaning.',
    description:
      'Stars (Lake Avenue Foundation) affirms, equips, and emboldens Pasadena-area youth to pursue a life of purpose, service, and meaning through mentorship and educational programs.',
  },
  laRegional: {
    name: 'Los Angeles Regional Food Bank',
    mission_statement:
      'To mobilize resources to alleviate hunger in Los Angeles County. We source, store and distribute food to a network of partner agencies and direct distribution programs, and we advocate for the systemic changes that end food insecurity.',
    description: '',
  },
  // Created 2026-08-06 with ZERO programs. The case the org tier exists for.
  communityFoodBank: {
    name: 'Community Food Bank',
    mission_statement:
      'Community Food Bank is a nonprofit dedicated to general in Fort Worth, TX. Their mission is to create a positive, lasting impact in their community through dedicated service and specialized programs.',
    description: '',
  },
};

describe('orgMovesPhysicalGoods, against the five live organizations', () => {
  it('qualifies the food bank that has programs', () => {
    expect(orgMovesPhysicalGoods(ORG.laRegional, LA_REGIONAL_FOOD_BANK)).toBe(true);
  });

  it('qualifies a food bank by NAME ALONE, with zero programs', () => {
    expect(orgMovesPhysicalGoods(ORG.communityFoodBank, [])).toBe(true);
  });

  it('does NOT qualify the education org, whose description mentions food distributed and meals', () => {
    expect(orgMovesPhysicalGoods(ORG.stars, STARS)).toBe(false);
  });

  it('does NOT qualify the demo org', () => {
    expect(orgMovesPhysicalGoods(ORG.demo, DEMO_ORG)).toBe(false);
  });

  it('does NOT qualify a community center with no programs', () => {
    expect(orgMovesPhysicalGoods(ORG.allPeoples, ALL_PEOPLES)).toBe(false);
  });

  it('qualifies on programs even when the org name says nothing', () => {
    expect(orgMovesPhysicalGoods({ ...ORG.stars }, LA_REGIONAL_FOOD_BANK)).toBe(true);
  });
});

describe('the org-identity tier', () => {
  it('matches both food banks on name', () => {
    expect(orgIdentitySignalsPhysicalGoods(ORG.laRegional)).toBe(true);
    expect(orgIdentitySignalsPhysicalGoods(ORG.communityFoodBank)).toBe(true);
  });

  it('rejects the other three orgs', () => {
    expect(orgIdentitySignalsPhysicalGoods(ORG.stars)).toBe(false);
    expect(orgIdentitySignalsPhysicalGoods(ORG.demo)).toBe(false);
    expect(orgIdentitySignalsPhysicalGoods(ORG.allPeoples)).toBe(false);
  });

  it('does NOT let an advocacy mission qualify on "hunger"', () => {
    // The exact shape of LA Regional's mission sentence, on an org that owns no
    // warehouse. `hunger` is name-only, so prose alone must not carry it.
    expect(
      orgIdentitySignalsPhysicalGoods({
        name: 'Coalition for Food Justice',
        mission_statement: 'To mobilize resources to alleviate hunger through policy advocacy.',
        description: 'We do not operate any facility; we lobby.',
      }),
    ).toBe(false);
  });

  it('does NOT qualify a "Food Justice Education" advocacy nonprofit', () => {
    expect(
      orgIdentitySignalsPhysicalGoods({
        name: 'Food Justice Education Project',
        mission_statement: 'Teaching food systems literacy in schools.',
        description: null,
      }),
    ).toBe(false);
  });

  it('matches a facility phrase in prose when the name is silent', () => {
    expect(
      orgIdentitySignalsPhysicalGoods({
        name: 'Second Harvest',
        mission_statement: null,
        description: 'We operate a 40,000 square foot food bank serving three counties.',
      }),
    ).toBe(true);
  });

  it('tolerates null identity fields', () => {
    expect(
      orgIdentitySignalsPhysicalGoods({
        name: null,
        mission_statement: null,
        description: null,
      }),
    ).toBe(false);
  });
});

describe('the two-tier split', () => {
  it('ignores broad terms that appear only in a description', () => {
    const wellness = STARS[5];
    expect(wellness.description).toContain('food distributed');
    expect(wellness.description).toContain('meals');
    expect(programSignalsPhysicalGoods(wellness)).toBe(false);
  });

  it('honours a broad term in the program name', () => {
    expect(
      programSignalsPhysicalGoods({
        name: 'Mobile Food Pantry',
        category: null,
        description: null,
      }),
    ).toBe(true);
  });

  it('honours a broad term carried by the category alone', () => {
    expect(
      programSignalsPhysicalGoods({
        name: 'Client Choice',
        category: 'Food Security',
        description: null,
      }),
    ).toBe(true);
  });

  it('honours a phrase term found only in the description', () => {
    expect(
      programSignalsPhysicalGoods({
        name: 'Client Choice',
        category: 'Community',
        description: 'Neighbours pick groceries off our warehouse shelves each Thursday.',
      }),
    ).toBe(true);
  });

  it('does not treat "mobile" as a signal', () => {
    expect(programSignalsPhysicalGoods(DEMO_ORG[6])).toBe(false);
  });

  it('tolerates null name, category and description', () => {
    expect(programSignalsPhysicalGoods({ name: null, category: null, description: null })).toBe(
      false,
    );
  });

  it('is case insensitive', () => {
    expect(
      programSignalsPhysicalGoods({
        name: 'MOBILE FOOD PANTRY',
        category: null,
        description: null,
      }),
    ).toBe(true);
  });
});

describe('matchingOperationsPrograms', () => {
  it('names the three food bank programs that trip the predicate', () => {
    const names = matchingOperationsPrograms(LA_REGIONAL_FOOD_BANK).map((p) => p.name);
    expect(names).toEqual([
      'Mobile Food Pantry',
      'Partner Agency Distribution',
      'Senior Brown Bag',
    ]);
  });

  it('returns nothing for the education org', () => {
    expect(matchingOperationsPrograms(STARS)).toEqual([]);
  });
});

describe('the rung constants mirror the migration', () => {
  it('is operations_tracking at 45', () => {
    expect(OPERATIONS_STEP_KEY).toBe('operations_tracking');
    expect(OPERATIONS_SORT_INDEX).toBe(45);
  });
});

describe('resolveOperationsAnswer', () => {
  const AT = '2026-08-06T02:30:00.000Z';

  it('records a named system as demand telemetry and settles the rung', () => {
    expect(
      resolveOperationsAnswer({ exit: 'runs_a_system', systemName: '  Primarius ' }, AT),
    ).toEqual({
      status: 'done',
      detail: {
        kind: 'operations_tracking',
        exit: 'runs_a_system',
        named_system: 'Primarius',
        recorded_at: AT,
      },
    });
  });

  it('promises no connection: the payload carries no adapter or credential field', () => {
    const { detail } = resolveOperationsAnswer(
      { exit: 'runs_a_system', systemName: 'the Microsoft division' },
      AT,
    );
    expect(Object.keys(detail).sort()).toEqual(['exit', 'kind', 'named_system', 'recorded_at']);
    expect(detail.inventory_module_candidate).toBeUndefined();
  });

  it('parks the rung as waiting when someone else holds it', () => {
    expect(
      resolveOperationsAnswer({ exit: 'someone_else', email: ' Ops@Example.ORG ' }, AT),
    ).toEqual({
      status: 'waiting',
      detail: {
        kind: 'operations_tracking',
        exit: 'someone_else',
        delegated_to_email: 'ops@example.org',
        recorded_at: AT,
      },
    });
  });

  it('flags an inventory-module candidate without provisioning anything', () => {
    expect(resolveOperationsAnswer({ exit: 'spreadsheets_or_nothing' }, AT)).toEqual({
      status: 'done',
      detail: {
        kind: 'operations_tracking',
        exit: 'spreadsheets_or_nothing',
        inventory_module_candidate: true,
        recorded_at: AT,
      },
    });
  });
});
