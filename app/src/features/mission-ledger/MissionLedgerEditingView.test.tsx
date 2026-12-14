import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';

import { MissionLedgerEditingView } from './MissionLedgerEditingView';
import type { Aspiration, Mission, Pillar, VoiceProfile } from '@api';

// ─── Mocks ────────────────────────────────────────────────────────────

const updateMissionMock = vi.fn();
const upsertMissionMock = vi.fn();
const createPillarMock = vi.fn();
const updatePillarMock = vi.fn();
const archivePillarMock = vi.fn();
const createAspirationMock = vi.fn();
const updateAspirationMock = vi.fn();
const retireAspirationMock = vi.fn();
const upsertVoiceProfileMock = vi.fn();
const updateVoiceProfileMock = vi.fn();
const listRevisionsMock = vi.fn();

vi.mock('@api', async () => {
  const actual = await vi.importActual<typeof import('@api')>('@api');
  return {
    ...actual,
    missionLedger: {
      getMission: vi.fn(),
      upsertMission: (...args: unknown[]) => upsertMissionMock(...args),
      updateMission: (...args: unknown[]) => updateMissionMock(...args),
      listPillars: vi.fn(),
      createPillar: (...args: unknown[]) => createPillarMock(...args),
      updatePillar: (...args: unknown[]) => updatePillarMock(...args),
      archivePillar: (...args: unknown[]) => archivePillarMock(...args),
      listAspirations: vi.fn(),
      createAspiration: (...args: unknown[]) => createAspirationMock(...args),
      updateAspiration: (...args: unknown[]) => updateAspirationMock(...args),
      retireAspiration: (...args: unknown[]) => retireAspirationMock(...args),
      getVoiceProfile: vi.fn(),
      upsertVoiceProfile: (...args: unknown[]) => upsertVoiceProfileMock(...args),
      updateVoiceProfile: (...args: unknown[]) => updateVoiceProfileMock(...args),
      listRevisions: (...args: unknown[]) => listRevisionsMock(...args),
      listSuggestedEdits: vi.fn(),
      getSuggestedEdit: vi.fn(),
      createSuggestedEdit: vi.fn(),
      approveSuggestedEdit: vi.fn(),
      rejectSuggestedEdit: vi.fn(),
    },
  };
});

// ─── Fixtures (DB-shape) ─────────────────────────────────────────────

const NP_ID = 'np-test-1';
const NOW = '2026-05-23T00:00:00Z';

const baseMission: Mission = {
  id: 'mission-1',
  nonprofit_id: NP_ID,
  tenant_id: NP_ID,
  mission_statement: 'Make transparency the default.',
  vision_statement: null,
  theory_of_change: null,
  primary_population: null,
  problem_statement: null,
  geographic_scope: null,
  source_attribution: {},
  source_record_id: null,
  source_system: 'mindlight',
  updated_by: null,
  created_at: NOW,
  updated_at: NOW,
  deleted_at: null,
};

const basePillar: Pillar = {
  id: 'pillar-1',
  nonprofit_id: NP_ID,
  tenant_id: NP_ID,
  slug: 'transparency',
  name: 'Transparency',
  description: 'Every dollar is traceable.',
  display_order: 0,
  archived_at: null,
  source_attribution: {},
  source_record_id: null,
  source_system: 'mindlight',
  updated_by: null,
  created_at: NOW,
  updated_at: NOW,
  deleted_at: null,
};

const baseAspiration: Aspiration = {
  id: 'aspiration-1',
  nonprofit_id: NP_ID,
  tenant_id: NP_ID,
  pillar_id: 'pillar-1',
  title: 'Audit-ready by 2028.',
  description: null,
  metric: null,
  target_horizon: 'by 2028',
  retired_at: null,
  source_attribution: {},
  source_record_id: null,
  source_system: 'mindlight',
  updated_by: null,
  created_at: NOW,
  updated_at: NOW,
  deleted_at: null,
};

const baseVoice: VoiceProfile = {
  id: 'voice-1',
  nonprofit_id: NP_ID,
  tenant_id: NP_ID,
  tone: 'precise, warm',
  style_notes: null,
  do_examples: [],
  dont_examples: [],
  vocabulary_preferences: {},
  source_attribution: {},
  source_record_id: null,
  source_system: 'mindlight',
  updated_by: null,
  created_at: NOW,
  updated_at: NOW,
  deleted_at: null,
};

const snapshot = {
  nonprofitId: NP_ID,
  mission: baseMission,
  pillars: [basePillar],
  aspirations: [baseAspiration],
  voiceProfile: baseVoice,
};

beforeEach(() => {
  vi.clearAllMocks();
  listRevisionsMock.mockResolvedValue({ data: [], error: null, count: 0 });
});

// ─── Tests ───────────────────────────────────────────────────────────

describe('MissionLedgerEditingView', () => {
  it('renders all four sections with Edit toggles for an admin', () => {
    render(<MissionLedgerEditingView snapshot={snapshot} viewerRole="admin" />);

    expect(screen.getByTestId('mission-ledger-editing-section-mission')).toBeDefined();
    expect(screen.getByTestId('mission-ledger-editing-section-pillars')).toBeDefined();
    expect(screen.getByTestId('mission-ledger-editing-section-aspirations')).toBeDefined();
    expect(screen.getByTestId('mission-ledger-editing-section-voice')).toBeDefined();

    expect(screen.getByTestId('mission-ledger-editing-section-mission-toggle')).toBeDefined();
  });

  it('hides the Edit toggle for non-admin viewers', () => {
    render(<MissionLedgerEditingView snapshot={snapshot} viewerRole="volunteer" />);

    expect(screen.queryByTestId('mission-ledger-editing-section-mission-toggle')).toBeNull();
    // Voice profile readout shows the admin-only notice.
    expect(screen.getByText(/voice profile is admin-only/i)).toBeDefined();
  });

  it('opens the mission editor and saves a patch through updateMission', async () => {
    updateMissionMock.mockResolvedValue({
      data: { ...baseMission, mission_statement: 'New' },
      error: null,
    });

    render(<MissionLedgerEditingView snapshot={snapshot} viewerRole="admin" />);

    fireEvent.click(screen.getByTestId('mission-ledger-editing-section-mission-toggle'));

    const input = screen.getByTestId('mission-statement-input') as HTMLTextAreaElement;
    expect(input.value).toBe('Make transparency the default.');

    fireEvent.change(input, { target: { value: 'A new mission' } });
    fireEvent.click(screen.getByTestId('mission-editor-save'));

    await waitFor(() => {
      expect(updateMissionMock).toHaveBeenCalledTimes(1);
    });
    expect(updateMissionMock).toHaveBeenCalledWith(
      NP_ID,
      expect.objectContaining({ mission_statement: 'A new mission' }),
    );
  });

  // UN-QUARANTINED 2026-06-29: the root cause (an infinite render loop in
  // PillarsEditor, where `active` was rebuilt every render and sat in a useEffect
  // dep array that called setForm) is fixed by memoizing `active`. This test now
  // guards against the loop returning; if PillarsEditor regresses, it hangs here.
  it('creates a new pillar when none exist and the admin saves the form', async () => {
    createPillarMock.mockResolvedValue({ data: basePillar, error: null });

    const empty = { ...snapshot, pillars: [] };
    render(<MissionLedgerEditingView snapshot={empty} viewerRole="admin" />);

    fireEvent.click(screen.getByTestId('mission-ledger-editing-section-pillars-toggle'));
    fireEvent.click(screen.getByTestId('pillars-add-button'));

    const nameInput = screen.getByTestId('pillar-name-input') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Capacity' } });

    fireEvent.click(screen.getByTestId('pillar-form-save'));

    await waitFor(() => {
      expect(createPillarMock).toHaveBeenCalledTimes(1);
    });
    expect(createPillarMock).toHaveBeenCalledWith(
      NP_ID,
      expect.objectContaining({ name: 'Capacity', slug: 'capacity' }),
    );
  });

  it('surfaces an inline error from the API and does not call onSaved', async () => {
    const onSaved = vi.fn();
    updateMissionMock.mockResolvedValue({ data: null, error: new Error('Permission denied') });

    render(<MissionLedgerEditingView snapshot={snapshot} viewerRole="admin" onSaved={onSaved} />);

    fireEvent.click(screen.getByTestId('mission-ledger-editing-section-mission-toggle'));
    fireEvent.click(screen.getByTestId('mission-editor-save'));

    await waitFor(() => {
      expect(screen.getByTestId('mission-editor-error')).toBeDefined();
    });
    expect(onSaved).not.toHaveBeenCalled();
  });
});
