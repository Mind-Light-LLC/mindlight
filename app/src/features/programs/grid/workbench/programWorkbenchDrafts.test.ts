import { describe, expect, it } from 'vitest';
import { programsPageFixture } from '../data/programsPageFixture';
import {
  buildIntakeFollowUpDraft,
  buildParticipantCheckInDraft,
  buildProgramOnePagerDraft,
} from './programWorkbenchDrafts';
import type { WorkbenchEnrollment, WorkbenchPerson } from './programWorkbenchData';

const person: WorkbenchPerson = {
  personId: 'person-1',
  displayName: 'Maya Lin',
  firstName: 'Maya',
  lastName: 'Lin',
  email: 'maya@example.org',
  phone: '',
  createdAt: '2026-11-10T10:00:00Z',
  notes: '',
  restricted: false,
  enrollments: [],
};

const enrollment: WorkbenchEnrollment = {
  enrollmentId: 'enr-1',
  hasServerId: true,
  programId: 'prog-pantry',
  programName: 'Community Food Pantry',
  status: 'active',
  stage: null,
  enrolledAt: '2026-11-10T10:00:00Z',
};

describe('programWorkbenchDrafts', () => {
  it('builds grounded check-in, one-pager, and intake follow-up Side Portal drafts with citations', () => {
    const checkIn = buildParticipantCheckInDraft(person, enrollment, 2);
    expect(checkIn.kind).toBe('stewardship_note');
    expect(checkIn.artifactKind).toBe('program-story');
    expect(checkIn.citations).toContain('Service ledger: 2 sessions logged today');

    const data = programsPageFixture();
    const onePager = buildProgramOnePagerDraft(data.programs[0], data);
    expect(onePager.kind).toBe('donor_brief');
    expect(onePager.bodyLabel).toBe('Program One-Pager');
    expect(onePager.citations).toEqual(
      expect.arrayContaining([
        'Program record: Community Food Pantry (status: active)',
        'Assigned lead: Ana Ruiz',
      ]),
    );

    const followUp = buildIntakeFollowUpDraft(
      person,
      { ...enrollment, status: 'referred' },
      'prog-mentors',
      'Youth Mentoring',
    );
    expect(followUp.kind).toBe('stewardship_note');
    expect(followUp.subject).toBe('Next steps for Youth Mentoring');
  });
});
