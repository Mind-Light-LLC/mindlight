/**
 * A whole Programs page of data with nothing read, for tests and the preview page: four
 * programs, a team of three, one campaign, two field reports and money for each program.
 * Every read is ready, the active count is absent as it is on the server today, and there
 * are no tab bodies, so a pop-up has nothing live to open. Pure; every call is a fresh copy.
 */
import type { FieldProposal } from '@api';
import type { ProgramFinancialsEntry } from '../../programs-view/useProgramFinancials';
import { deriveProgramHealth, type ProgramFinancials } from '../../utils/programFinancialHealth';
import type { RosterMember } from '../../utils/programStaff';
import {
  fieldReportsOf,
  readOf,
  type ProgramsPageData,
  type ProgramsPageProgram,
} from './programsPageData';

const ORG = 'org-fixture';

function programs(): ProgramsPageProgram[] {
  return [
    {
      id: 'prog-pantry',
      name: 'Community Food Pantry',
      status: 'active',
      category: 'food',
      budget: 85000,
      lead_team_member_id: 'team-ana',
      assigned_staff: ['team-ana', 'team-ben'],
    },
    {
      id: 'prog-mentors',
      name: 'Youth Mentoring',
      status: 'active',
      category: 'education',
      budget: 40000,
      lead_team_member_id: null,
      assigned_staff: [],
    },
    {
      id: 'prog-housing',
      name: 'Housing Navigation',
      status: 'planning',
      category: 'housing',
      budget: null,
      lead_team_member_id: 'team-cam',
      assigned_staff: ['team-cam'],
    },
    // Its lead has left the team, so the lead resolves to nobody.
    {
      id: 'prog-reading',
      name: 'Summer Reading',
      status: 'paused',
      category: 'education',
      budget: 12000,
      lead_team_member_id: 'team-gone',
      assigned_staff: [],
    },
  ];
}

function roster(): RosterMember[] {
  const named = (id: string, fullName: string, title: string): RosterMember => ({
    id,
    profile_id: `profile-${id}`,
    job_title: title,
    role: 'staff',
    profiles: { full_name: fullName, avatar_url: null },
  });
  return [
    named('team-ana', 'Ana Ruiz', 'Program Director'),
    named('team-ben', 'Ben Okafor', 'Case Manager'),
    // Invited and never onboarded: no profile, so the name comes from the job title.
    { id: 'team-cam', profile_id: null, job_title: 'Housing Coordinator', profiles: null },
  ];
}

function report(id: string, programId: string | null, mediaUrl: string | null): FieldProposal {
  return {
    id,
    nonprofit_id: ORG,
    program_id: programId,
    channel_id: null,
    message_id: null,
    kind: 'outcome_report',
    proposed: {
      summary: 'Served dinner at the pantry',
      suggestedValue: 40,
      suggestedUnit: 'meals',
      metricName: null,
      occurredAt: '2026-11-08T18:00:00Z',
    },
    evidence: {
      body: '40 meals tonight',
      mediaUrl,
      phone: null,
      workerName: 'Pantry volunteer',
      channel: 'sms',
      derivation: 'fixture',
    },
    confidence: 'unreviewed',
    status: 'pending',
    created_at: '2026-11-08T18:05:00Z',
  };
}

function money(entry: ProgramFinancials): ProgramFinancialsEntry {
  return { ...entry, health: deriveProgramHealth(entry) };
}

export function programsPageFixture(overrides: Partial<ProgramsPageData> = {}): ProgramsPageData {
  const ready = readOf(false, null);
  return {
    nonprofitId: ORG,
    programs: programs(),
    campaigns: [
      {
        id: 'camp-winter',
        name: 'Winter Food Drive',
        status: 'active',
        raised: 18000,
        goal: 25000,
        program_id: 'prog-pantry',
      },
    ],
    roster: roster(),
    mappedProgramIds: new Set(['prog-pantry']),
    peopleServed: { active_people: 57, enrollments: 63, service_events: 140 },
    activeEnrollment: null,
    fieldReports: fieldReportsOf([
      report('report-1', 'prog-pantry', 'photos/report-1.jpg'),
      report('report-2', null, null),
    ]),
    financials: {
      'prog-pantry': money({ moneyIn: 18000, spend: 52000, budget: 85000, coverage: 40 }),
      'prog-mentors': money({ moneyIn: null, spend: 36000, budget: 40000, coverage: null }),
      'prog-housing': money({ moneyIn: null, spend: null, budget: null, coverage: null }),
      'prog-reading': money({ moneyIn: null, spend: 14000, budget: 12000, coverage: null }),
    },
    reads: { programs: ready, fieldReports: ready, financials: ready },
    bodies: null,
    retry: () => undefined,
    ...overrides,
  };
}
