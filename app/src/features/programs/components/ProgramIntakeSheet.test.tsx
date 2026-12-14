import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ProgramInfo } from '../hooks/useBeneficiaries';
import { ProgramIntakeSheet } from './ProgramIntakeSheet';

const { invokeSpy, listPeopleSpy, enrollPersonSpy, receiptSpy } = vi.hoisted(() => ({
  invokeSpy: vi.fn(),
  listPeopleSpy: vi.fn(),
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

vi.mock('@api', () => ({
  api: { invoke: invokeSpy },
  programsApi: {
    listPeople: listPeopleSpy,
    enrollPerson: enrollPersonSpy,
  },
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => receiptSpy,
}));

const CRISIS_PROGRAM: ProgramInfo = {
  id: 'prog-helpline',
  name: 'Crisis Helpline & Legal Advocacy',
  category: 'legal_aid',
  workspace_config: {
    program_case_v1: {
      caseVersion: 1,
      personNoun: 'survivor',
      stages: [
        { id: 'triage', label: 'Safety triage' },
        { id: 'active_plan', label: 'Active safety plan' },
      ],
      services: [{ id: 'hotline_call', label: 'Helpline call', unit: 'call' }],
      intakeFields: [
        {
          id: 'preferred_language',
          label: 'Preferred language',
          kind: 'select',
          options: ['English', 'Hindi', 'Punjabi', 'Urdu'],
          required: true,
        },
        {
          id: 'safe_to_leave_voicemail',
          label: 'Safe to leave voicemail',
          kind: 'boolean',
        },
      ],
    },
  },
};

const PANTRY_PROGRAM: ProgramInfo = {
  id: 'prog-pantry',
  name: 'Neighborhood Food Pantry',
  category: 'food_security',
};

function selectOption(label: RegExp, optionName: RegExp | string) {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(screen.getByRole('option', { name: optionName }));
}

describe('ProgramIntakeSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listPeopleSpy.mockResolvedValue({ data: { people: [] }, error: null });
    enrollPersonSpy.mockResolvedValue({
      data: { enrollment: { id: 'enr-1' }, alreadyEnrolled: false },
      error: null,
    });
    invokeSpy.mockResolvedValue({
      data: {
        beneficiary: {
          id: 'enr-new',
          enrollment_id: 'enr-new',
          person_id: 'per-new',
          first_name: 'Asha',
        },
      },
      error: null,
    });
  });

  it('starts with aria-invalid="false", announces errors on submit, and focuses the first invalid control', async () => {
    render(
      <ProgramIntakeSheet
        open
        onClose={vi.fn()}
        nonprofitId="np-1"
        programs={[PANTRY_PROGRAM]}
        selectedProgramId="prog-pantry"
        onSaved={vi.fn()}
      />,
    );

    const firstNameInput = screen.getByLabelText(/first name/i);
    expect(firstNameInput).toHaveAttribute('aria-invalid', 'false');
    expect(firstNameInput).not.toHaveAttribute('aria-describedby');

    fireEvent.click(screen.getByRole('button', { name: /save intake/i }));

    await waitFor(() => {
      expect(firstNameInput).toHaveAttribute('aria-invalid', 'true');
    });
    const describedById = firstNameInput.getAttribute('aria-describedby');
    expect(describedById).toBeTruthy();
    expect(document.getElementById(describedById!)).toHaveTextContent(/first name is required/i);
    expect(document.activeElement).toBe(firstNameInput);
    expect(invokeSpy).not.toHaveBeenCalled();
  });

  it('defaults restricted confidentiality on for crisis/legal programs and prefills draft fields from pasted notes with provenance', async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <ProgramIntakeSheet
        open
        onClose={onClose}
        nonprofitId="np-1"
        programs={[CRISIS_PROGRAM]}
        selectedProgramId="prog-helpline"
        defaultStatus="referred"
        roster={[
          {
            id: 'staff-1',
            profile_id: 'staff-1',
            role: 'Caseworker',
            profiles: { full_name: 'Meera Rao' },
          },
        ]}
        onSaved={onSaved}
      />,
    );

    const confidentialCheckbox = screen.getByRole('checkbox', {
      name: /confidential record/i,
    }) as HTMLInputElement;
    expect(confidentialCheckbox.checked).toBe(true);

    fireEvent.change(screen.getByLabelText(/paste call or walk-in notes/i), {
      target: {
        value:
          'Caller: Asha Patel | 510-555-0199 | asha@example.org | Fremont, CA. Speaks Hindi, needs legal consultation.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /prefill draft fields/i }));

    expect(screen.getByText(/drafted from pasted notes/i)).toBeInTheDocument();
    expect((screen.getByLabelText(/first name/i) as HTMLInputElement).value).toBe('Asha');
    expect((screen.getByLabelText(/last name/i) as HTMLInputElement).value).toBe('Patel');
    expect((screen.getByLabelText(/phone/i) as HTMLInputElement).value).toBe('510-555-0199');
    expect((screen.getByLabelText(/^email$/i) as HTMLInputElement).value).toBe('asha@example.org');
    expect(screen.getByLabelText(/preferred language/i)).toHaveTextContent('Hindi');
    expect(invokeSpy).not.toHaveBeenCalled();

    selectOption(/stage/i, /safety triage/i);
    selectOption(/^assigned caseworker$/i, /meera rao/i);
    fireEvent.click(screen.getByRole('button', { name: /save intake/i }));

    await waitFor(() => {
      expect(invokeSpy).toHaveBeenCalledWith(
        'nonprofit-api',
        expect.objectContaining({
          action: 'manage-programs',
          programAction: 'add_beneficiary',
          nonprofitId: 'np-1',
          programId: 'prog-helpline',
          data: expect.objectContaining({
            beneficiary: expect.objectContaining({
              first_name: 'Asha',
              last_name: 'Patel',
              restricted: true,
              status: 'referred',
            }),
          }),
        }),
      );
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(receiptSpy.success).toHaveBeenCalled();
  });

  it('reuses an existing person across programs via enrollPerson instead of duplicating identity', async () => {
    listPeopleSpy.mockResolvedValue({
      data: {
        people: [
          {
            id: 'person-existing',
            display_name: 'Sunita Kaur',
            first_name: 'Sunita',
            last_name: 'Kaur',
            phone: '510-555-0144',
            restricted: true,
            enrollments: [{ id: 'enr-0', program_id: 'prog-pantry', program_name: 'Food Pantry' }],
          },
        ],
      },
      error: null,
    });

    const onSaved = vi.fn();
    render(
      <ProgramIntakeSheet
        open
        onClose={vi.fn()}
        nonprofitId="np-1"
        programs={[CRISIS_PROGRAM, PANTRY_PROGRAM]}
        selectedProgramId="prog-helpline"
        onSaved={onSaved}
      />,
    );

    fireEvent.change(screen.getByLabelText(/search existing people/i), {
      target: { value: 'Sunita' },
    });
    fireEvent.click(screen.getByRole('button', { name: /find person/i }));

    const selectButton = await screen.findByRole('button', { name: /select sunita kaur/i });
    fireEvent.click(selectButton);

    selectOption(/preferred language/i, /^punjabi$/i);
    fireEvent.click(screen.getByRole('button', { name: /save intake/i }));

    await waitFor(() => {
      expect(enrollPersonSpy).toHaveBeenCalledWith(
        'np-1',
        expect.objectContaining({
          personId: 'person-existing',
          programId: 'prog-helpline',
          intake: expect.objectContaining({ preferred_language: 'Punjabi' }),
        }),
      );
    });
    expect(invokeSpy).not.toHaveBeenCalledWith(
      'nonprofit-api',
      expect.objectContaining({ programAction: 'add_beneficiary' }),
    );
    expect(onSaved).toHaveBeenCalledTimes(1);
  });
});
