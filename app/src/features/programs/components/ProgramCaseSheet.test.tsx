import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Beneficiary, ProgramInfo } from '../hooks/useBeneficiaries';
import { ProgramCaseSheet } from './ProgramCaseSheet';

const { invokeSpy, recordServiceSpy, enrollPersonSpy, receiptSpy } = vi.hoisted(() => ({
  invokeSpy: vi.fn(),
  recordServiceSpy: vi.fn(),
  enrollPersonSpy: vi.fn(),
  receiptSpy: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
    permission: vi.fn(),
    partial: vi.fn(),
  },
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    api: { invoke: invokeSpy },
    programsApi: {
      ...actual.programsApi,
      recordService: recordServiceSpy,
      enrollPerson: enrollPersonSpy,
    },
  };
});

vi.mock('@components/ui/Toast', () => ({
  useToast: () => receiptSpy,
}));

const PROGRAMS: ProgramInfo[] = [
  {
    id: 'prog-helpline',
    name: 'Helpline',
    workspace_config: {
      program_case_v1: {
        caseVersion: 1,
        personNoun: 'survivor',
        stages: [
          { id: 'triage', label: 'Safety triage' },
          { id: 'plan', label: 'Safety plan' },
        ],
        services: [
          { id: 'safety_call', label: 'Safety check-in call', unit: 'call' },
          { id: 'legal_clinic', label: 'Legal clinic session', unit: 'session' },
        ],
        intakeFields: [],
      },
    },
  },
  {
    id: 'prog-housing',
    name: 'Transitional Housing',
  },
];

const BENEFICIARY: Beneficiary = {
  id: 'enr-101',
  enrollment_id: 'enr-101',
  person_id: 'person-101',
  first_name: 'Kiran',
  last_name: 'Gill',
  phone: '510-555-0188',
  status: 'referred',
  stage: 'triage',
  restricted: true,
  notes: 'Initial helpline intake completed.',
  programs: ['Helpline'],
};

function selectOption(label: RegExp, optionName: RegExp | string) {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(screen.getByRole('option', { name: optionName }));
}

describe('ProgramCaseSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invokeSpy.mockResolvedValue({ data: { beneficiary: BENEFICIARY }, error: null });
    recordServiceSpy.mockResolvedValue({ data: { event: { id: 'svc-1' } }, error: null });
    enrollPersonSpy.mockResolvedValue({
      data: { enrollment: { id: 'enr-202' }, alreadyEnrolled: false },
      error: null,
    });
  });

  it('updates enrollment status, stage, confidentiality, and notes via update_beneficiary', async () => {
    const onUpdated = vi.fn();
    render(
      <ProgramCaseSheet
        beneficiary={BENEFICIARY}
        onClose={vi.fn()}
        nonprofitId="np-1"
        programId="prog-helpline"
        programs={PROGRAMS}
        onUpdated={onUpdated}
      />,
    );

    selectOption(/enrollment status/i, /^active$/i);
    selectOption(/case stage/i, /safety plan/i);
    fireEvent.change(screen.getByLabelText(/case notes/i), {
      target: { value: 'Safety plan reviewed with advocate.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save case updates/i }));

    await waitFor(() => {
      expect(invokeSpy).toHaveBeenCalledWith(
        'nonprofit-api',
        expect.objectContaining({
          action: 'manage-programs',
          programAction: 'update_beneficiary',
          nonprofitId: 'np-1',
          data: expect.objectContaining({
            id: 'enr-101',
            status: 'active',
            stage: 'plan',
            notes: 'Safety plan reviewed with advocate.',
            restricted: true,
          }),
        }),
      );
    });
    expect(onUpdated).toHaveBeenCalledTimes(1);
    expect(receiptSpy.success).toHaveBeenCalled();
  });

  it('logs a delivered service from the program catalog via recordService', async () => {
    const onUpdated = vi.fn();
    render(
      <ProgramCaseSheet
        beneficiary={BENEFICIARY}
        onClose={vi.fn()}
        nonprofitId="np-1"
        programId="prog-helpline"
        programs={PROGRAMS}
        onUpdated={onUpdated}
      />,
    );

    selectOption(/service delivered/i, /legal clinic session/i);
    fireEvent.change(screen.getByLabelText(/quantity/i), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /log service/i }));

    await waitFor(() => {
      expect(recordServiceSpy).toHaveBeenCalledWith(
        'np-1',
        expect.objectContaining({
          enrollmentId: 'enr-101',
          serviceId: 'legal_clinic',
          quantity: 2,
        }),
      );
    });
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it('refers the person to another program with referredFromEnrollmentId', async () => {
    const onUpdated = vi.fn();
    render(
      <ProgramCaseSheet
        beneficiary={BENEFICIARY}
        onClose={vi.fn()}
        nonprofitId="np-1"
        programId="prog-helpline"
        programs={PROGRAMS}
        onUpdated={onUpdated}
      />,
    );

    selectOption(/refer to program/i, /transitional housing/i);
    fireEvent.change(screen.getByLabelText(/referral note/i), {
      target: { value: 'Needs transitional housing placement.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send referral/i }));

    await waitFor(() => {
      expect(enrollPersonSpy).toHaveBeenCalledWith('np-1', {
        personId: 'person-101',
        programId: 'prog-housing',
        status: 'referred',
        referredFromEnrollmentId: 'enr-101',
        notes: 'Needs transitional housing placement.',
      });
    });
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });
});
