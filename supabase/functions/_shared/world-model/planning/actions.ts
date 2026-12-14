/**
 * Action generators — produce candidate ActionDescriptors from current state.
 *
 * Given the current WorldModelSnapshot, these generators identify
 * reasonable next actions the nonprofit could take. They are the "idea
 * factory" for the planner — producing candidates that the evaluator
 * then scores against goals.
 *
 * Action generation is domain-aware:
 *   - Grant actions: submit new applications, follow up on pending
 *   - Donor actions: launch recurring campaigns, stewardship outreach
 *   - Program actions: expand, consolidate, add
 *   - Capacity actions: hire, partner, upskill
 *
 * Generators don't evaluate quality — that's the evaluator's job.
 * They only produce structurally valid candidates.
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import type { ActionDescriptor, Effect } from '../state/effects.ts';

// ─── Action Template Types ────────────────────────────────────────────────

/**
 * Action category — maps to planning domains.
 */
export type ActionCategory =
  | 'grant_application'
  | 'donor_engagement'
  | 'campaign_launch'
  | 'program_expansion'
  | 'capacity_building';

/**
 * A candidate action — an ActionDescriptor with metadata for the evaluator.
 */
export type CandidateAction = {
  /** The underlying action to simulate. */
  action: ActionDescriptor;
  /** Which category this belongs to. */
  category: ActionCategory;
  /** Estimated effort (person-hours). */
  estimatedEffort: number;
  /** Prerequisites that must be true for this action to be viable. */
  prerequisites: string[];
  /** Why this action was generated (context). */
  rationale: string;
};

// ─── Grant Action Generators ──────────────────────────────────────────────

/**
 * Generate candidate grant actions based on current pipeline state.
 */
export function generateGrantActions(snapshot: WorldModelSnapshot): CandidateAction[] {
  const candidates: CandidateAction[] = [];
  const now = new Date().toISOString();

  const activeGrants = snapshot.grants.filter(
    (g) => !['awarded', 'declined', 'dismissed'].includes(g.status),
  );
  const awardedGrants = snapshot.grants.filter((g) => g.status === 'awarded');
  const activePrograms = snapshot.programs.filter((p) => p.status === 'active');

  // Action: Submit a new grant application (for each active program without one)
  for (const program of activePrograms) {
    const hasActiveGrant = activeGrants.some((g) => g.programId === program.id);
    if (!hasActiveGrant) {
      const grantId = `gen-grant-${program.id}-${Date.now()}`;
      const effects: Effect[] = [
        {
          kind: 'add_entity',
          collection: 'grants',
          entity: {
            id: grantId,
            nonprofitId: snapshot.nonprofitId,
            programId: program.id,
            name: `Grant application for ${program.name}`,
            funderName: null,
            status: 'drafting',
            amountRequested: program.budget ?? 50000,
            amountAwarded: null,
            deadline: null,
            focusArea: program.focusArea ?? null,
            createdAt: now,
            updatedAt: now,
          },
        },
      ];

      candidates.push({
        action: {
          name: `Submit grant for ${program.name}`,
          description: `Draft and submit a grant application to fund the ${program.name} program.`,
          effects,
          createdAt: now,
          sourceCapability: 'planning_generator',
        },
        category: 'grant_application',
        estimatedEffort: 40,
        prerequisites: [`Program "${program.name}" is active`, 'Grant writer available'],
        rationale: `${program.name} has no active grant applications — a funding gap.`,
      });
    }
  }

  // Action: Submit additional grant if pipeline is thin (< 3 active)
  if (activeGrants.length < 3 && activePrograms.length > 0) {
    const targetProgram = activePrograms[0];
    const grantId = `gen-grant-pipeline-${Date.now()}`;
    const effects: Effect[] = [
      {
        kind: 'add_entity',
        collection: 'grants',
        entity: {
          id: grantId,
          nonprofitId: snapshot.nonprofitId,
          programId: targetProgram.id,
          name: 'Diversification grant application',
          funderName: null,
          status: 'researching',
          amountRequested: 75000,
          amountAwarded: null,
          deadline: null,
          focusArea: targetProgram.focusArea ?? null,
          createdAt: now,
          updatedAt: now,
        },
      },
    ];

    candidates.push({
      action: {
        name: 'Diversify grant pipeline',
        description:
          'Research and begin a new grant application to diversify funding sources (pipeline currently thin).',
        effects,
        createdAt: now,
        sourceCapability: 'planning_generator',
      },
      category: 'grant_application',
      estimatedEffort: 20,
      prerequisites: ['Grant writer available', 'Funder research capacity'],
      rationale: `Only ${activeGrants.length} active grant(s) — below recommended pipeline of 3+.`,
    });
  }

  // Action: Follow up on awarded grants nearing end (for reporting/renewal)
  for (const grant of awardedGrants) {
    candidates.push({
      action: {
        name: `Prepare renewal for ${grant.name}`,
        description: `Begin renewal or reporting process for awarded grant "${grant.name}".`,
        effects: [
          {
            kind: 'update_entity',
            collection: 'grants',
            entityId: grant.id,
            changes: { status: 'reporting' },
          },
        ],
        createdAt: now,
        sourceCapability: 'planning_generator',
      },
      category: 'grant_application',
      estimatedEffort: 16,
      prerequisites: ['Grant outcomes documented', 'Financial reports prepared'],
      rationale: 'Awarded grants need reporting/renewal to maintain funder relationships.',
    });
  }

  return candidates;
}

// ─── Donor Action Generators ──────────────────────────────────────────────

/**
 * Generate candidate donor engagement actions.
 */
export function generateDonorActions(snapshot: WorldModelSnapshot): CandidateAction[] {
  const candidates: CandidateAction[] = [];
  const now = new Date().toISOString();

  const completedDonations = snapshot.donations.filter((d) => d.status === 'completed');
  const recurringDonors = snapshot.donations.filter((d) => d.type === 'recurring');
  const uniqueDonorIds = new Set(
    completedDonations.filter((d) => d.donorId).map((d) => d.donorId!),
  );

  // Action: Launch a recurring donation campaign (if few recurring donors)
  if (recurringDonors.length < 5) {
    const campaignId = `gen-campaign-recurring-${Date.now()}`;
    candidates.push({
      action: {
        name: 'Launch recurring donation campaign',
        description:
          'Create a campaign focused on converting one-time donors to recurring monthly supporters.',
        effects: [
          {
            kind: 'add_entity',
            collection: 'campaigns',
            entity: {
              id: campaignId,
              nonprofitId: snapshot.nonprofitId,
              programId: null,
              name: 'Monthly Giving Program Launch',
              description: 'Convert one-time donors to recurring monthly supporters.',
              status: 'active',
              goal: Math.max(10000, completedDonations.length * 500),
              raised: 0,
              startDate: now,
              endDate: null,
              createdAt: now,
              updatedAt: now,
            },
          },
        ],
        createdAt: now,
        sourceCapability: 'planning_generator',
      },
      category: 'donor_engagement',
      estimatedEffort: 24,
      prerequisites: ['Donor email list available', 'Campaign messaging approved'],
      rationale: `Only ${recurringDonors.length} recurring donor(s) — opportunity to build predictable revenue.`,
    });
  }

  // Action: Donor stewardship outreach (if enough lapsed donors)
  if (uniqueDonorIds.size > 5) {
    candidates.push({
      action: {
        name: 'Donor stewardship outreach',
        description:
          'Reach out to existing donors with impact updates and thank-you messages to improve retention.',
        effects: [], // Stewardship is relational, not a state mutation
        createdAt: now,
        sourceCapability: 'planning_generator',
      },
      category: 'donor_engagement',
      estimatedEffort: 8,
      prerequisites: ['Impact data collected', 'Communication templates ready'],
      rationale: `${uniqueDonorIds.size} unique donors — stewardship can improve retention and reactivation.`,
    });
  }

  return candidates;
}

// ─── Campaign Action Generators ───────────────────────────────────────────

/**
 * Generate candidate campaign actions.
 */
export function generateCampaignActions(snapshot: WorldModelSnapshot): CandidateAction[] {
  const candidates: CandidateAction[] = [];
  const now = new Date().toISOString();

  const activeCampaigns = snapshot.campaigns.filter((c) => c.status === 'active');
  const activePrograms = snapshot.programs.filter((p) => p.status === 'active');

  // Action: Launch a campaign for a program without one
  for (const program of activePrograms) {
    const hasCampaign = activeCampaigns.some((c) => c.programId === program.id);
    if (!hasCampaign) {
      const campaignId = `gen-campaign-${program.id}-${Date.now()}`;
      candidates.push({
        action: {
          name: `Launch fundraising campaign for ${program.name}`,
          description: `Create a targeted fundraising campaign to support the ${program.name} program.`,
          effects: [
            {
              kind: 'add_entity',
              collection: 'campaigns',
              entity: {
                id: campaignId,
                nonprofitId: snapshot.nonprofitId,
                programId: program.id,
                name: `Support ${program.name}`,
                description: `Help fund our ${program.name} program.`,
                status: 'active',
                goal: program.budget ?? 25000,
                raised: 0,
                startDate: now,
                endDate: null,
                createdAt: now,
                updatedAt: now,
              },
            },
          ],
          createdAt: now,
          sourceCapability: 'planning_generator',
        },
        category: 'campaign_launch',
        estimatedEffort: 16,
        prerequisites: [`Program "${program.name}" is active`, 'Campaign assets ready'],
        rationale: `${program.name} has no active fundraising campaign.`,
      });
    }
  }

  return candidates;
}

// ─── Program Action Generators ────────────────────────────────────────────

/**
 * Generate candidate program actions.
 */
export function generateProgramActions(snapshot: WorldModelSnapshot): CandidateAction[] {
  const candidates: CandidateAction[] = [];
  const now = new Date().toISOString();

  const activePrograms = snapshot.programs.filter((p) => p.status === 'active');
  const planningPrograms = snapshot.programs.filter((p) => p.status === 'planning');

  // Action: Launch planned programs
  for (const program of planningPrograms) {
    candidates.push({
      action: {
        name: `Launch ${program.name}`,
        description: `Activate the planned program "${program.name}" — move from planning to active delivery.`,
        effects: [
          {
            kind: 'update_entity',
            collection: 'programs',
            entityId: program.id,
            changes: { status: 'active', updatedAt: now },
          },
        ],
        createdAt: now,
        sourceCapability: 'planning_generator',
      },
      category: 'program_expansion',
      estimatedEffort: 40,
      prerequisites: ['Funding secured', 'Staff assigned', 'Launch plan approved'],
      rationale: `${program.name} is in planning — ready to activate when resources align.`,
    });
  }

  // Action: Add a new program (if capacity exists)
  if (activePrograms.length < 6) {
    const programId = `gen-program-new-${Date.now()}`;
    candidates.push({
      action: {
        name: 'Explore new program area',
        description:
          'Begin planning a new program to expand mission reach into an adjacent service area.',
        effects: [
          {
            kind: 'add_entity',
            collection: 'programs',
            entity: {
              id: programId,
              nonprofitId: snapshot.nonprofitId,
              name: 'New program (planning)',
              description: null,
              status: 'planning',
              budget: null,
              focusArea: null,
              startDate: null,
              endDate: null,
              createdAt: now,
              updatedAt: now,
            },
          },
        ],
        createdAt: now,
        sourceCapability: 'planning_generator',
      },
      category: 'program_expansion',
      estimatedEffort: 80,
      prerequisites: ['Board approval', 'Needs assessment completed', 'Funding identified'],
      rationale: `Currently ${activePrograms.length} active program(s) — capacity exists for expansion.`,
    });
  }

  return candidates;
}

// ─── Capacity Action Generators ───────────────────────────────────────────

/**
 * Generate candidate capacity-building actions.
 */
export function generateCapacityActions(snapshot: WorldModelSnapshot): CandidateAction[] {
  const candidates: CandidateAction[] = [];
  const now = new Date().toISOString();

  const activeTeam = snapshot.team.filter((t) => t.status === 'active');
  const activePrograms = snapshot.programs.filter((p) => p.status === 'active');

  // Action: Hire if team is small relative to programs
  if (activeTeam.length < activePrograms.length * 2) {
    const memberId = `gen-team-${Date.now()}`;
    candidates.push({
      action: {
        name: 'Hire additional team member',
        description:
          'Recruit a new team member to increase capacity relative to active program load.',
        effects: [
          {
            kind: 'add_entity',
            collection: 'team',
            entity: {
              id: memberId,
              nonprofitId: snapshot.nonprofitId,
              name: 'New hire (planned)',
              role: 'program_staff',
              status: 'active',
              email: null,
              createdAt: now,
              updatedAt: now,
            },
          },
        ],
        createdAt: now,
        sourceCapability: 'planning_generator',
      },
      category: 'capacity_building',
      estimatedEffort: 60,
      prerequisites: ['Budget approved for hire', 'Job description drafted'],
      rationale: `Team of ${activeTeam.length} managing ${activePrograms.length} programs — ratio suggests capacity strain.`,
    });
  }

  return candidates;
}

// ─── All Generators Combined ──────────────────────────────────────────────

/**
 * Generate all candidate actions across all domains.
 * Returns a flat list of candidates the planner can evaluate and rank.
 */
export function generateAllCandidates(snapshot: WorldModelSnapshot): CandidateAction[] {
  return [
    ...generateGrantActions(snapshot),
    ...generateDonorActions(snapshot),
    ...generateCampaignActions(snapshot),
    ...generateProgramActions(snapshot),
    ...generateCapacityActions(snapshot),
  ];
}
