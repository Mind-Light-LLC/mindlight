import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';

vi.mock('@api', () => ({
  campaignsApi: {
    fetchDonations: () => Promise.resolve({ data: [], error: null }),
    fetchGrantApplications: () => Promise.resolve({ data: [], error: null }),
  },
  missionLedger: { listPillars: () => Promise.resolve({ data: [], error: null }) },
}));
// The receipt door (DR-007), mocked at the module boundary: the cover field
// hands it to the upload guard.
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));
vi.mock('@features/phil', () => ({ DASHBOARD_TAB_ACCENTS: { programs: '#059669' } }));

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
});

afterEach(() => vi.clearAllMocks());

import { ProgramBlueprintSheet } from './ProgramBlueprintSheet';
import { PROGRAM_DRAFT_CONTRACT } from './programDraftContract';
import { programRecordToDraft } from './programRecordToDraft';

function renderCreate(overrides: Partial<React.ComponentProps<typeof ProgramBlueprintSheet>> = {}) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(
    <ProgramBlueprintSheet
      open
      onClose={vi.fn()}
      mode="create"
      initialDraft={PROGRAM_DRAFT_CONTRACT.empty()}
      nonprofitId="org-1"
      programs={[]}
      isAtLimit={false}
      onSave={onSave}
      {...overrides}
    />,
  );
  return onSave;
}

describe('ProgramBlueprintSheet', () => {
  it('creates via handleSave with toCreateData output', async () => {
    const onSave = renderCreate();
    fireEvent.change(screen.getByRole('textbox', { name: 'Program name' }), {
      target: { value: 'Test Program' },
    });
    fireEvent.click(screen.getByTestId('blueprint-primary'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const payload = onSave.mock.calls[0][0] as Record<string, unknown>;
    expect(payload.name).toBe('Test Program');
    const workspaceConfig = payload.workspace_config as Record<string, unknown>;
    expect((workspaceConfig.creation_context as Record<string, unknown>).source).toBe(
      'blueprint_sheet',
    );
  });

  it('blocks save and shows validation messages when the name is empty', () => {
    const onSave = renderCreate();
    fireEvent.click(screen.getByTestId('blueprint-primary'));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/required/i)).toBeInTheDocument();
  });

  it('keeps the sheet open with values intact when save fails', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('Save failed'));
    renderCreate({ onSave });
    const nameInput = screen.getByRole('textbox', { name: 'Program name' });
    fireEvent.change(nameInput, { target: { value: 'Resilient Program' } });
    fireEvent.click(screen.getByTestId('blueprint-primary'));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Save failed');
    expect(screen.getByRole('textbox', { name: 'Program name' })).toHaveValue('Resilient Program');
  });

  it('disables create at the plan limit with honest copy', () => {
    renderCreate({ isAtLimit: true });
    expect(screen.getByTestId('blueprint-primary')).toBeDisabled();
    expect(screen.getByText("You have reached your plan's program limit.")).toBeInTheDocument();
  });

  it('edits via handleSave with toUpdateData preserving passthrough columns', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const record = {
      id: 'prog-1',
      name: 'Original Name',
      category: 'food',
      status: 'active',
      assigned_staff: ['user-1'],
      workspace_config: { program_spec_v1: { problem_statement: 'Hunger' } },
    };
    render(
      <ProgramBlueprintSheet
        open
        onClose={vi.fn()}
        mode="edit"
        initialDraft={programRecordToDraft(record)}
        nonprofitId="org-1"
        programs={[record]}
        isAtLimit={false}
        onSave={onSave}
      />,
    );
    const nameInput = screen.getByRole('textbox', { name: 'Program name' });
    expect(nameInput).toHaveValue('Original Name');
    fireEvent.change(nameInput, { target: { value: 'Updated Name' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const payload = onSave.mock.calls[0][0] as Record<string, unknown>;
    expect(payload.name).toBe('Updated Name');
    expect(payload.status).toBe('active');
    expect(payload.assigned_staff).toEqual(['user-1']);
    const workspaceConfig = payload.workspace_config as Record<string, unknown>;
    expect(workspaceConfig.program_spec_v1).toEqual({ problem_statement: 'Hunger' });
  });
});
