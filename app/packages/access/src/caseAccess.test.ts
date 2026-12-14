import {
  isForbiddenIndexTarget,
  mayReadGrantRecords,
  mayReadOrgResource,
  mayReadProgramRecords,
  mayReadResource,
  mayWriteGrantRecords,
  orgChunkVisible,
  type AccessChannel,
  type SensitiveResource,
} from './caseAccess.ts';
import { describe, expect, it } from './testCompat.ts';

const RESOURCES: SensitiveResource[] = [
  'case',
  'case_note',
  'finance',
  'donor',
  'grant',
  'program',
];
const CHANNELS: AccessChannel[] = ['web', 'imessage', 'sms'];

const seat = (
  role: string | null,
  extra: {
    basis?: 'leadership' | 'capabilities' | 'no_seat' | 'unresolved';
    denied?: string[];
    callerScope?: string;
    capabilities?: string[];
  } = {},
) => ({
  role,
  basis: extra.basis ?? 'capabilities',
  denied: extra.denied ?? [],
  callerScope: extra.callerScope ?? 'workspace',
  capabilities: extra.capabilities ?? null,
});

describe('role matrix across web, iMessage, and SMS', () => {
  const expectSame = (
    role: string | null,
    resource: SensitiveResource,
    allowed: boolean,
    extra = {},
  ) => {
    for (const channel of CHANNELS) {
      expect(mayReadResource({ ...seat(role, extra), resource, channel })).toBe(allowed);
    }
  };

  it('a volunteer reads active programs only and never case, case notes, finance, donor book, or grants', () => {
    expectSame('volunteer', 'case', false);
    expectSame('volunteer', 'case_note', false);
    expectSame('volunteer', 'finance', false);
    expectSame('volunteer', 'donor', false);
    expectSame('volunteer', 'grant', false);
    expectSame('volunteer', 'program', true);
    expect(mayWriteGrantRecords(seat('volunteer'))).toBe(false);
  });

  it('a donor fails closed on internal case, finance, donor book, grant, and workspace program records', () => {
    for (const resource of RESOURCES) {
      expectSame('donor', resource, false);
      expectSame('donor', resource, false, { callerScope: 'donor_portal' });
    }
    expect(mayWriteGrantRecords(seat('donor'))).toBe(false);
  });

  it('a board member reads finance, donor rollups, grants, and programs and never case notes or grant writes', () => {
    expectSame('board_member', 'case', false);
    expectSame('board_member', 'case_note', false);
    expectSame('board_chair', 'case', false);
    expectSame('board_chair', 'case_note', false);
    expectSame('board_member', 'finance', true);
    expectSame('board_member', 'donor', true);
    expectSame('board_member', 'grant', true);
    expectSame('board_member', 'program', true);
    expect(mayWriteGrantRecords(seat('board_member'))).toBe(false);
    expect(mayWriteGrantRecords(seat('board_chair'))).toBe(true);
  });

  it('staff read case notes, grants, and programs and not finance or donors without capability', () => {
    expectSame('staff', 'case', true);
    expectSame('staff', 'case_note', true);
    expectSame('staff', 'grant', true);
    expectSame('staff', 'program', true);
    expectSame('staff', 'finance', false, { denied: ['finance', 'donors'] });
    expectSame('staff', 'donor', false, { denied: ['finance', 'donors'] });
    expect(mayWriteGrantRecords(seat('staff'))).toBe(false);
    expect(mayWriteGrantRecords(seat('grants_manager'))).toBe(true);
  });

  it('field workers require explicit grant capability to read grants', () => {
    expect(
      mayReadGrantRecords(seat('field_worker', { capabilities: ['feature:impact_crm'] })),
    ).toBe(false);
    expect(
      mayReadGrantRecords(
        seat('field_worker', {
          capabilities: ['feature:impact_crm', 'feature:grant_orchestrator'],
        }),
      ),
    ).toBe(true);
  });

  it('missing, whitespace-only, external, and unknown roles fail closed on every resource', () => {
    for (const badRole of [
      null,
      '',
      '   ',
      'viewer',
      'auditor_external',
      'foundation_representative',
      'govt_official',
    ]) {
      for (const resource of RESOURCES) {
        expectSame(badRole, resource, false);
      }
      expect(mayWriteGrantRecords(seat(badRole))).toBe(false);
      expect(mayReadProgramRecords(seat(badRole))).toBe(false);
    }
  });

  it('an admin reads every resource in their own org', () => {
    for (const resource of RESOURCES) {
      expectSame('admin', resource, true, { basis: 'leadership' });
    }
  });
});

describe('cross-tenant reads', () => {
  it('refuses another org even for an admin', () => {
    for (const channel of CHANNELS) {
      for (const resource of RESOURCES) {
        expect(
          mayReadOrgResource({
            ...seat('admin', { basis: 'leadership' }),
            resource,
            channel,
            actorOrgId: 'org-a',
            rowOrgId: 'org-b',
          }),
        ).toBe(false);
      }
    }
  });

  it('allows a staff case note only inside the actor org', () => {
    expect(
      mayReadOrgResource({
        ...seat('staff'),
        resource: 'case_note',
        channel: 'imessage',
        actorOrgId: 'org-a',
        rowOrgId: 'org-a',
      }),
    ).toBe(true);
  });
});

describe('org chunks and the indexer', () => {
  it('never returns a case-note chunk, including to staff and leadership', () => {
    expect(orgChunkVisible('case_notes', seat('staff'))).toBe(false);
    expect(orgChunkVisible('case_note', seat('admin', { basis: 'leadership' }))).toBe(false);
    expect(orgChunkVisible('program', seat('staff'), 'case_notes')).toBe(false);
    expect(orgChunkVisible('program', null)).toBe(true);
  });

  it('hides finance, donor, and grant chunks from a volunteer or unknown role and shows them to an admin', () => {
    const volunteer = seat('volunteer', { denied: ['finance', 'donors'] });
    const unknown = seat('viewer');
    const admin = seat('admin', { basis: 'leadership' });
    expect(orgChunkVisible('financial_summary', volunteer)).toBe(false);
    expect(orgChunkVisible('donor_summary', volunteer)).toBe(false);
    expect(orgChunkVisible('grant', volunteer)).toBe(false);
    expect(orgChunkVisible('program', unknown)).toBe(false);
    expect(orgChunkVisible('financial_summary', admin)).toBe(true);
    expect(orgChunkVisible('transactions', admin)).toBe(true);
    expect(orgChunkVisible('grant', admin)).toBe(true);
  });

  it('refuses to index case tables', () => {
    expect(isForbiddenIndexTarget('workspace_file', 'case_notes')).toBe(true);
    expect(isForbiddenIndexTarget('case_note', 'people')).toBe(true);
    expect(isForbiddenIndexTarget('program', 'nonprofit_programs')).toBe(false);
  });
});
