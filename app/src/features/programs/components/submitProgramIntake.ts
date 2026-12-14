import { api, programsApi } from '@api';
import type { ProgramCaseFieldV1 } from '@lib/programCaseV1';
import type { Beneficiary } from '../hooks/useBeneficiaries';
import type { ExistingPersonOption } from './ProgramIntakePersonFields';

export type IntakeStatusOption = 'active' | 'waitlisted' | 'referred';

export interface SubmitProgramIntakeParams {
  isDemoMode: boolean;
  nonprofitId: string;
  programId: string;
  selectedPerson: ExistingPersonOption | null;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  city: string;
  stateCode: string;
  restricted: boolean;
  status: IntakeStatusOption;
  stage: string;
  ownerProfileId: string;
  notes: string;
  intakeFields: ProgramCaseFieldV1[];
  customValues: Record<string, string | boolean>;
  onDemoCreated?: (_row: Beneficiary) => void;
}

export async function submitProgramIntake(params: SubmitProgramIntakeParams): Promise<string> {
  const intakeSummary = params.intakeFields
    .filter((f) => params.customValues[f.id] !== undefined && params.customValues[f.id] !== '')
    .map((f) => `${f.label}: ${String(params.customValues[f.id])}`)
    .join(' | ');
  const mergedNotes = [params.notes.trim(), intakeSummary].filter(Boolean).join('\n') || null;

  if (params.isDemoMode || !params.nonprofitId) {
    params.onDemoCreated?.({
      id: `demo-${Date.now()}`,
      first_name: params.selectedPerson?.first_name ?? params.firstName.trim(),
      last_name: params.selectedPerson?.last_name ?? params.lastName.trim(),
      phone: params.phone.trim(),
      email: params.email.trim(),
      city: params.city.trim(),
      state: params.stateCode.trim(),
      restricted: params.restricted,
      status: params.status,
      notes: mergedNotes ?? '',
      enrollment_date: new Date().toISOString(),
    });
    return 'Intake recorded.';
  }

  if (params.selectedPerson) {
    const res = await programsApi.enrollPerson(params.nonprofitId, {
      personId: params.selectedPerson.id,
      programId: params.programId,
      status: params.status,
      stage: params.stage || null,
      ownerProfileId: params.ownerProfileId || null,
      intake: params.customValues,
      notes: params.notes.trim() || null,
    });
    if (res?.error) throw new Error('Could not enroll person.');
    return 'Intake saved to program roster.';
  }

  const addRes = await api.invoke('nonprofit-api', {
    action: 'manage-programs',
    programAction: 'add_beneficiary',
    nonprofitId: params.nonprofitId,
    programId: params.programId,
    data: {
      beneficiary: {
        first_name: params.firstName.trim(),
        last_name: params.lastName.trim(),
        phone: params.phone.trim(),
        email: params.email.trim(),
        city: params.city.trim(),
        state: params.stateCode.trim(),
        restricted: params.restricted,
        status: params.status,
        notes: mergedNotes ?? '',
      },
    },
  });
  if (addRes?.error) throw new Error('Could not save intake.');
  const createdId = (addRes?.data as { beneficiary?: { id?: string } } | null)?.beneficiary?.id;
  if (createdId && (params.stage || params.ownerProfileId)) {
    await api.invoke('nonprofit-api', {
      action: 'manage-programs',
      programAction: 'update_beneficiary',
      nonprofitId: params.nonprofitId,
      data: {
        id: createdId,
        stage: params.stage || null,
        owner_profile_id: params.ownerProfileId || null,
      },
    });
  }
  return 'Intake saved to program roster.';
}
