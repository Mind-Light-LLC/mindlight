import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getMissionMock = vi.fn();
const listPillarsMock = vi.fn();
const listAspirationsMock = vi.fn();
const getVoiceProfileMock = vi.fn();
const bootstrapMock = vi.fn();

vi.mock('@api', async () => {
  const actual = await vi.importActual<typeof import('@api')>('@api');
  return {
    ...actual,
    missionLedger: {
      getMission: (...a: unknown[]) => getMissionMock(...a),
      listPillars: (...a: unknown[]) => listPillarsMock(...a),
      listAspirations: (...a: unknown[]) => listAspirationsMock(...a),
      getVoiceProfile: (...a: unknown[]) => getVoiceProfileMock(...a),
    },
    bootstrapMissionLedger: (...a: unknown[]) => bootstrapMock(...a),
  };
});

import { MissionLedgerReviewRoute } from './MissionLedgerReviewRoute';

const ORG = 'org-1';

function emptyReads() {
  getMissionMock.mockResolvedValue({ data: null, error: null });
  listPillarsMock.mockResolvedValue({ data: [], error: null });
  listAspirationsMock.mockResolvedValue({ data: [], error: null });
  getVoiceProfileMock.mockResolvedValue({ data: null, error: null });
}

function populatedMission() {
  return {
    id: 'm1',
    nonprofit_id: ORG,
    mission_statement: 'We feed people.',
    vision_statement: null,
    theory_of_change: null,
    primary_population: null,
    problem_statement: null,
    geographic_scope: null,
    source_attribution: {},
    updated_by: null,
    source_system: 'bootstrap-from-public-data',
    source_record_id: null,
    created_at: '2026-08-26T10:00:00.000Z',
    updated_at: '2026-08-26T10:00:00.000Z',
    deleted_at: null,
  };
}

function renderRoute() {
  return render(
    <MemoryRouter initialEntries={[`/mission-ledger/${ORG}/review`]}>
      <Routes>
        <Route path="/mission-ledger/:nonprofitId/review" element={<MissionLedgerReviewRoute />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('MissionLedgerReviewRoute', () => {
  beforeEach(() => {
    [
      getMissionMock,
      listPillarsMock,
      listAspirationsMock,
      getVoiceProfileMock,
      bootstrapMock,
    ].forEach((m) => m.mockReset());
    bootstrapMock.mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('composes a starter when it finds an empty Ledger, then renders what landed', async () => {
    // First read empty, bootstrap runs, second read has content.
    getMissionMock
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValue({ data: populatedMission(), error: null });
    listPillarsMock.mockResolvedValue({ data: [], error: null });
    listAspirationsMock.mockResolvedValue({ data: [], error: null });
    getVoiceProfileMock.mockResolvedValue({ data: null, error: null });

    renderRoute();

    await waitFor(() => expect(bootstrapMock).toHaveBeenCalledWith(ORG));
    await waitFor(() =>
      expect(screen.getByTestId('mission-ledger-review-route')).toBeInTheDocument(),
    );
    expect(screen.getByText('We feed people.')).toBeInTheDocument();
  });

  it('does NOT re-run the bootstrap when the org already has a Ledger', async () => {
    getMissionMock.mockResolvedValue({ data: populatedMission(), error: null });
    listPillarsMock.mockResolvedValue({ data: [], error: null });
    listAspirationsMock.mockResolvedValue({ data: [], error: null });
    getVoiceProfileMock.mockResolvedValue({ data: null, error: null });

    renderRoute();

    await waitFor(() =>
      expect(screen.getByTestId('mission-ledger-review-route')).toBeInTheDocument(),
    );
    expect(bootstrapMock).not.toHaveBeenCalled();
  });

  it('still renders, with a reason, when composing the starter fails', async () => {
    emptyReads();
    bootstrapMock.mockResolvedValue({ data: null, error: new Error('website unreachable') });

    renderRoute();

    await waitFor(() =>
      expect(screen.getByTestId('mission-ledger-review-notice')).toBeInTheDocument(),
    );
    expect(screen.getByTestId('mission-ledger-review-notice')).toHaveTextContent(
      'website unreachable',
    );
  });

  it('surfaces a read failure instead of pretending the Ledger is empty', async () => {
    getMissionMock.mockResolvedValue({ data: null, error: new Error('permission denied') });
    listPillarsMock.mockResolvedValue({ data: [], error: null });
    listAspirationsMock.mockResolvedValue({ data: [], error: null });
    getVoiceProfileMock.mockResolvedValue({ data: null, error: null });

    renderRoute();

    await waitFor(() =>
      expect(screen.getByTestId('mission-ledger-review-error')).toBeInTheDocument(),
    );
    // A failed read must never be mistaken for "nothing there yet" and trigger a write.
    expect(bootstrapMock).not.toHaveBeenCalled();
  });

  it('reads nothing when the URL carries no organization', async () => {
    // Mounted without the :nonprofitId segment, so useParams yields undefined
    // and the hook takes its guard. That branch had no coverage until the
    // consistent-return fix gave it a cleanup, and an untested guard is how a
    // short-circuit quietly stops short-circuiting.
    render(
      <MemoryRouter initialEntries={['/mission-ledger/review']}>
        <Routes>
          <Route path="/mission-ledger/review" element={<MissionLedgerReviewRoute />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('mission-ledger-review-error')).toBeInTheDocument(),
    );
    expect(screen.getByText('No organization in the URL.')).toBeInTheDocument();
    // The point of the guard is that it runs BEFORE any read or write.
    expect(getMissionMock).not.toHaveBeenCalled();
    expect(bootstrapMock).not.toHaveBeenCalled();
  });
});
