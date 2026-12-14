/**
 * In-memory fixtures for `/__previews/campaign-blueprint`.
 *
 * Two contrasting nonprofits so reviewers can toggle live between a 2-person
 * community food bank and an 8-person youth scholarship organization and watch
 * the Campaigns Blueprint side sheet adapt its recommended types, reusable
 * history, and Phil-drafted copy in real time.
 */
import type { CampaignOrgUnderstanding } from '@features/campaigns';

export interface CampaignBlueprintPreviewOrgFixture {
  id: 'foodbank' | 'youth';
  shortLabel: string;
  understanding: CampaignOrgUnderstanding;
  programOptions: Array<{ id: string; name: string }>;
  teamMembers: Array<{ id: string; name: string; role: string }>;
  existingCampaigns: Array<Record<string, unknown>>;
}

export const CAMPAIGN_PREVIEW_ORG_FIXTURES: Record<
  'foodbank' | 'youth',
  CampaignBlueprintPreviewOrgFixture
> = {
  foodbank: {
    id: 'foodbank',
    shortLabel: 'Harvest Table Food Bank',
    understanding: {
      orgId: 'harvest-table-food-bank',
      orgName: 'Harvest Table Food Bank',
      orgSlug: 'harvest-table',
      causeLabel: 'Community food access · East Bay, CA',
      teamSizeLabel: '2-person team',
      typicalAskRange: '$10k - $35k',
      defaultGoal: 22000,
      defaultMode: 'initiative',
      recentConversations: [
        {
          when: '2 days ago',
          summary:
            'Elena asked about expanding cold storage to 3 East Bay partner church sites before January.',
        },
        {
          when: '6 days ago',
          summary: 'Marcus flagged rising grocery box demand ahead of winter school break.',
        },
      ],
      seasonalPattern:
        'December year-end window: 2025 Winter Food Drive raised $18,400 from 142 donors.',
      recommendedTypes: ['program', 'multi-year', 'equipment', 'emergency'],
      facets: [
        {
          id: 'f-identity',
          facet: 'identity',
          label: 'Identity',
          summary: 'Community food bank serving 640 East Bay households monthly (2-person staff).',
          source: 'nonprofit_field_facts',
        },
        {
          id: 'f-programs',
          facet: 'programs',
          label: 'Programs',
          summary: 'Mobile Food Pantry, Weekend Family Boxes, and Cold Storage Hub buildout.',
          source: 'programs',
        },
        {
          id: 'f-funding',
          facet: 'funding',
          label: 'Funding pattern',
          summary: 'Seasonal community drives ($12k-$25k) plus equipment and cold-chain grants.',
          source: 'phil_memory:funding',
        },
        {
          id: 'f-working',
          facet: 'working',
          label: 'House rules',
          summary: 'Plain-English donor copy; never publish beneficiary names or photos.',
          source: 'phil_memory:working',
        },
      ],
      pastCampaigns: [
        {
          id: 'past-winter-drive',
          name: '2025 Winter Food Drive',
          campaignType: 'program',
          campaignMode: 'fundraising',
          raised: 18400,
          goal: 18000,
          programId: 'prog-weekend-boxes',
          programName: 'Weekend Family Boxes',
          impactStatement:
            'Every $60 funds two weeks of fresh produce and pantry staples for a local family.',
          description:
            'Annual November-December community drive promoted with partner elementary schools.',
          startDate: '2025-11-01',
          endDate: '2025-12-31',
          fundraisingLink: 'https://mindlight.studio/give/harvest-table/2025-winter-food-drive',
          phases: [],
        },
        {
          id: 'past-van-repair',
          name: 'Mobile Pantry Van & Cooler',
          campaignType: 'equipment',
          campaignMode: 'initiative',
          raised: 12000,
          goal: 12000,
          programId: 'prog-mobile-pantry',
          programName: 'Mobile Food Pantry',
          impactStatement:
            'Keep our refrigerated pantry van on the road across four neighborhood stops every week.',
          description:
            'Two-stage equipment goal covering compressor replacement and insulated shelving.',
          startDate: '2025-04-01',
          endDate: '2025-06-30',
          fundraisingLink: 'https://mindlight.studio/give/harvest-table/mobile-pantry-van',
          phases: [
            {
              id: 'p1',
              title: 'Phase 1: Compressor & retrofit',
              summary: 'Install commercial refrigeration unit and pass county inspection.',
            },
            {
              id: 'p2',
              title: 'Phase 2: Route relaunch',
              summary: 'Resume Thursday afternoon deliveries across all four sites.',
            },
          ],
        },
      ],
    },
    programOptions: [
      { id: 'prog-mobile-pantry', name: 'Mobile Food Pantry' },
      { id: 'prog-weekend-boxes', name: 'Weekend Family Boxes' },
      { id: 'prog-cold-storage', name: 'Cold Storage Hub' },
    ],
    teamMembers: [
      { id: 'tm-elena', name: 'Elena Morales', role: 'Executive Director' },
      { id: 'tm-marcus', name: 'Marcus Lin', role: 'Operations Coordinator' },
    ],
    existingCampaigns: [
      {
        id: 'past-winter-drive',
        name: '2025 Winter Food Drive',
        description:
          'Every $60 funds two weeks of fresh produce and pantry staples for a local family.',
        status: 'completed',
        goal: 18000,
        raised: 18400,
        donorCount: 142,
        grantCount: 1,
        campaign_type: 'program',
      },
      {
        id: 'past-van-repair',
        name: 'Mobile Pantry Van & Cooler',
        description:
          'Keep our refrigerated pantry van on the road across four neighborhood stops every week.',
        status: 'completed',
        goal: 12000,
        raised: 12000,
        donorCount: 64,
        grantCount: 2,
        campaign_type: 'equipment',
      },
    ],
  },
  youth: {
    id: 'youth',
    shortLabel: 'Bright Harbor Youth',
    understanding: {
      orgId: 'bright-harbor-youth',
      orgName: 'Bright Harbor Youth',
      orgSlug: 'bright-harbor',
      causeLabel: 'Youth mentoring & college access · Oakland, CA',
      teamSizeLabel: '8-person team',
      typicalAskRange: '$25k - $75k',
      defaultGoal: 50000,
      defaultMode: 'fundraising',
      recentConversations: [
        {
          when: 'Yesterday',
          summary: 'Christina reviewed a $25k board match pledge for first-gen college stipends.',
        },
        {
          when: '5 days ago',
          summary: 'Devon asked Phil to prep year-end matching donor outreach for alumni.',
        },
      ],
      seasonalPattern:
        'December year-end window: matching appeals convert 2.1x higher with alumni donors.',
      recommendedTypes: ['scholarship', 'matching', 'event', 'annual-fund'],
      facets: [
        {
          id: 'y-identity',
          facet: 'identity',
          label: 'Identity',
          summary: 'Youth mentoring and college scholarship org serving 214 Oakland students.',
          source: 'nonprofit_field_facts',
        },
        {
          id: 'y-programs',
          facet: 'programs',
          label: 'Programs',
          summary: 'First-Gen College Scholarships, After-School Mentoring, and Summer STEM Lab.',
          source: 'programs',
        },
        {
          id: 'y-funding',
          facet: 'funding',
          label: 'Funding pattern',
          summary: 'Annual gala, 1:1 matching appeals, and multi-year scholarship cohorts.',
          source: 'phil_memory:funding',
        },
        {
          id: 'y-working',
          facet: 'working',
          label: 'House rules',
          summary: 'Cite 94% graduation rate; board reviews named scholarship tiers.',
          source: 'phil_memory:working',
        },
      ],
      pastCampaigns: [
        {
          id: 'past-scholars-2025',
          name: '2025 First-Gen Scholars Fund',
          campaignType: 'scholarship',
          campaignMode: 'fundraising',
          raised: 42500,
          goal: 40000,
          programId: 'prog-scholarships',
          programName: 'First-Gen College Scholarships',
          impactStatement:
            'Fund tuition stipends, laptops, and 1-on-1 advising for first-generation Oakland college students.',
          description: 'Spring scholarship appeal anchored by a $15k matching gift.',
          startDate: '2025-03-01',
          endDate: '2025-05-31',
          fundraisingLink: 'https://mindlight.studio/give/bright-harbor/2025-first-gen-scholars',
          phases: [],
        },
        {
          id: 'past-gala-2025',
          name: '2025 Harbor Lights Gala',
          campaignType: 'event',
          campaignMode: 'fundraising',
          raised: 64000,
          goal: 60000,
          programId: 'prog-mentoring',
          programName: 'After-School Mentoring',
          impactStatement:
            'One evening of community celebration funding a full year of weekly youth mentoring.',
          description: 'Annual October dinner + paddle raise with 180 guests.',
          startDate: '2025-08-15',
          endDate: '2025-10-20',
          fundraisingLink: 'https://mindlight.studio/give/bright-harbor/2025-harbor-lights-gala',
          phases: [],
        },
      ],
    },
    programOptions: [
      { id: 'prog-scholarships', name: 'First-Gen College Scholarships' },
      { id: 'prog-mentoring', name: 'After-School Mentoring' },
      { id: 'prog-stem', name: 'Summer STEM Lab' },
    ],
    teamMembers: [
      { id: 'tm-christina', name: 'Christina Alvarez', role: 'Executive Director' },
      { id: 'tm-devon', name: 'Devon Brooks', role: 'Development Lead' },
    ],
    existingCampaigns: [
      {
        id: 'past-scholars-2025',
        name: '2025 First-Gen Scholars Fund',
        description:
          'Fund tuition stipends, laptops, and 1-on-1 advising for first-generation Oakland college students.',
        status: 'completed',
        goal: 40000,
        raised: 42500,
        donorCount: 118,
        grantCount: 3,
        campaign_type: 'scholarship',
      },
      {
        id: 'past-gala-2025',
        name: '2025 Harbor Lights Gala',
        description:
          'One evening of community celebration funding a full year of weekly youth mentoring.',
        status: 'completed',
        goal: 60000,
        raised: 64000,
        donorCount: 184,
        grantCount: 2,
        campaign_type: 'event',
      },
    ],
  },
};
