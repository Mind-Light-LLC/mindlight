import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { parseProgramCaseFromWorkspaceConfig } from '@lib/programCaseV1';
import {
  PROGRAM_DRAFT_CONTRACT,
  toCreateData,
  toUpdateData,
  type ProgramDraftPayload,
} from './programDraftContract';
import { ProgramCaseFieldsSection } from './ProgramCaseFieldsSection';

function Harness({ initial }: { initial?: Partial<ProgramDraftPayload> }) {
  const [draft, setDraft] = React.useState<ProgramDraftPayload>(() => ({
    ...PROGRAM_DRAFT_CONTRACT.empty(),
    name: 'Survivor Advocacy',
    ...initial,
  }));
  return (
    <div>
      <ProgramCaseFieldsSection
        draft={draft}
        accent="#10b981"
        patch={(partial) => setDraft((prev) => ({ ...prev, ...partial }))}
      />
      <output data-testid="create-json">{JSON.stringify(toCreateData(draft))}</output>
      <output data-testid="update-json">{JSON.stringify(toUpdateData(draft))}</output>
    </div>
  );
}

describe('ProgramCaseFieldsSection', () => {
  it('writes valid ProgramCaseV1 intake fields, stages, and services into workspace_config via workspaceConfigSeed', () => {
    render(<Harness />);

    fireEvent.change(screen.getByLabelText(/what you call a person served/i), {
      target: { value: 'survivor' },
    });

    fireEvent.change(screen.getByLabelText(/new intake question/i), {
      target: { value: 'Preferred language' },
    });
    fireEvent.click(screen.getByLabelText(/question type/i));
    fireEvent.click(screen.getByRole('option', { name: /^select$/i }));
    fireEvent.change(screen.getByLabelText(/choices/i), {
      target: { value: 'English, Hindi, Punjabi' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /must answer at intake/i }));
    fireEvent.click(screen.getByRole('button', { name: /add question/i }));

    fireEvent.change(screen.getByLabelText(/new stage label/i), {
      target: { value: 'Safety triage' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add stage/i }));

    fireEvent.change(screen.getByLabelText(/new service name/i), {
      target: { value: 'Legal consultation' },
    });
    fireEvent.change(screen.getByLabelText(/service unit/i), {
      target: { value: 'session' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add service/i }));

    const createPayload = JSON.parse(screen.getByTestId('create-json').textContent || '{}');
    const parsed = parseProgramCaseFromWorkspaceConfig(createPayload.workspace_config);
    expect(parsed.ok).toBe(true);
    expect(parsed.caseConfig?.personNoun).toBe('survivor');
    expect(parsed.caseConfig?.intakeFields).toEqual([
      {
        id: 'preferred_language',
        label: 'Preferred language',
        kind: 'select',
        options: ['English', 'Hindi', 'Punjabi'],
        required: true,
      },
    ]);
    expect(parsed.caseConfig?.stages).toEqual([{ id: 'safety_triage', label: 'Safety triage' }]);
    expect(parsed.caseConfig?.services).toEqual([
      { id: 'legal_consultation', label: 'Legal consultation', unit: 'session' },
    ]);

    const updatePayload = JSON.parse(screen.getByTestId('update-json').textContent || '{}');
    const parsedUpdate = parseProgramCaseFromWorkspaceConfig(updatePayload.workspace_config);
    expect(parsedUpdate.ok).toBe(true);
    expect(parsedUpdate.caseConfig?.services[0]?.id).toBe('legal_consultation');
  });
});
