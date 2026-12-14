import { beforeEach, describe, expect, it, vi } from 'vitest';
import { programsApi } from '../../../programs';
import { enrollPerson, recordService } from './caseSpine';
import { APPROVAL_REQUIRED } from './shared';

vi.mock('../../../programs', () => ({
  programsApi: { enrollPerson: vi.fn(), recordService: vi.fn() },
}));

const NP = 'np-1';
const APPROVED = { executeImmediately: true };

beforeEach(() => vi.clearAllMocks());

describe('program_enroll_person', () => {
  const base = { ...APPROVED, program_id: 'p1', person_id: 'person-1' };

  it('refuses without the approve flag and touches nothing', async () => {
    const out = await enrollPerson({ program_id: 'p1', person_id: 'person-1' }, NP);
    expect(out.message).toBe(APPROVAL_REQUIRED);
    expect(programsApi.enrollPerson).not.toHaveBeenCalled();
  });

  it('enrolls through the manage-programs door', async () => {
    vi.mocked(programsApi.enrollPerson).mockResolvedValue({
      data: { enrollment: { id: 'e1' }, alreadyEnrolled: false },
      error: null,
    } as never);
    const ok = await enrollPerson({ ...base, status: 'waitlisted' }, NP);
    expect(ok.success).toBe(true);
    expect(programsApi.enrollPerson).toHaveBeenCalledWith(
      NP,
      expect.objectContaining({ personId: 'person-1', programId: 'p1', status: 'waitlisted' }),
    );
  });

  it('says so when the person is already enrolled', async () => {
    vi.mocked(programsApi.enrollPerson).mockResolvedValue({
      data: { enrollment: { id: 'e1' }, alreadyEnrolled: true },
      error: null,
    } as never);
    const out = await enrollPerson(base, NP);
    expect(out.message).toContain('already enrolled');
  });

  it('refuses an exit status and a missing person', async () => {
    expect((await enrollPerson({ ...base, status: 'exited' }, NP)).success).toBe(false);
    expect((await enrollPerson({ ...APPROVED, program_id: 'p1' }, NP)).success).toBe(false);
    expect(programsApi.enrollPerson).not.toHaveBeenCalled();
  });
});

describe('program_record_service', () => {
  const base = { ...APPROVED, enrollment_id: 'e1', service_id: 's1' };

  it('refuses without the approve flag and touches nothing', async () => {
    const out = await recordService({ enrollment_id: 'e1', service_id: 's1' }, NP);
    expect(out.message).toBe(APPROVAL_REQUIRED);
    expect(programsApi.recordService).not.toHaveBeenCalled();
  });

  it('records a service through the manage-programs door', async () => {
    vi.mocked(programsApi.recordService).mockResolvedValue({
      data: { event: { service_label: 'Tutoring session' } },
      error: null,
    } as never);
    const ok = await recordService({ ...base, quantity: 2 }, NP);
    expect(ok.message).toContain('Tutoring session');
    expect(programsApi.recordService).toHaveBeenCalledWith(NP, {
      enrollmentId: 'e1',
      serviceId: 's1',
      quantity: 2,
    });
  });

  it('refuses a negative quantity and an unreadable date', async () => {
    expect((await recordService({ ...base, quantity: -1 }, NP)).success).toBe(false);
    expect((await recordService({ ...base, occurred_at: 'not a date' }, NP)).success).toBe(false);
    expect(programsApi.recordService).not.toHaveBeenCalled();
  });
});
