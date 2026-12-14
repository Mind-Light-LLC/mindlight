import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PhilBoardPackageCard } from './PhilBoardPackageCard';

type InputState =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | {
      state: 'ready';
      inputs: {
        transactions: unknown[];
        donations: unknown[];
        cash: { balance: number | null; asOf: string | null; currency: string | null };
        cashIssue: string | null;
      };
    };

const mocks = vi.hoisted(() => ({
  inputState: { state: 'loading' } as InputState,
  gaps: [] as string[],
  prepare: vi.fn(),
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({ nonprofit: { id: 'np-1', name: 'Test Org' } }),
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuthSession: () => ({ user: { id: 'user-1' } }),
}));
vi.mock('@features/financials/tabs/reporting/board-package/useBoardPackageInputs', () => ({
  useBoardPackageInputs: () => mocks.inputState,
}));
vi.mock('@features/financials/tabs/reporting/board-package/boardPackageGaps', () => ({
  boardPackageGaps: () => mocks.gaps,
  stagedReportingMonth: (key: string) =>
    key === '2026-08'
      ? { key, label: 'August 2026', periodStart: '2026-08-01', periodEnd: '2026-08-31' }
      : null,
}));
vi.mock('@features/financials/tabs/reporting/board-package/prepareBoardPackage', () => ({
  prepareBoardPackage: (...args: unknown[]) => mocks.prepare(...args),
}));

const ACTION = {
  kind: 'board_package_prepare' as const,
  monthKey: '2026-08',
  monthLabel: 'August 2026',
  prose: null,
};

const READY_INPUTS = {
  transactions: [{ transaction_date: '2026-08-02' }],
  donations: [],
  cash: { balance: 5400, asOf: '2026-09-20', currency: 'USD' },
  cashIssue: null,
};
const READY: InputState = { state: 'ready', inputs: READY_INPUTS };

function renderCard(over: Partial<Parameters<typeof PhilBoardPackageCard>[0]> = {}) {
  return render(<PhilBoardPackageCard action={ACTION} nonprofitId="np-1" allowApprove {...over} />);
}

const approve = () => screen.getByTestId('phil-board-package-approve') as HTMLButtonElement;

beforeEach(() => {
  mocks.inputState = READY;
  mocks.gaps = [];
  mocks.prepare.mockReset();
});

describe('PhilBoardPackageCard', () => {
  it('shows the month and the bank balance as-of date before approval, and prepares nothing', () => {
    renderCard();
    expect(screen.getByText('Board package: August 2026')).toBeTruthy();
    expect(screen.getByTestId('phil-board-package-inputs').textContent).toContain(
      'August 2026 (2026-08-01 to 2026-08-31)',
    );
    expect(screen.getByTestId('phil-board-package-cash').textContent).toContain(
      'as of September 20, 2026',
    );
    expect(approve().disabled).toBe(false);
    expect(mocks.prepare).not.toHaveBeenCalled();
  });

  it('says what is missing and keeps approval off', () => {
    mocks.inputState = {
      state: 'ready',
      inputs: { ...READY_INPUTS, cash: { balance: null, asOf: null, currency: null } },
    };
    mocks.gaps = ['No bank balance is on record.'];
    renderCard();
    expect(screen.getByTestId('phil-board-package-cash').textContent).toBe('Not on record');
    expect(screen.getByTestId('phil-board-package-gaps').textContent).toContain(
      'No bank balance is on record.',
    );
    expect(approve().disabled).toBe(true);
  });

  it('treats a failed read as a gap, never as an empty input', () => {
    mocks.inputState = { state: 'error', message: 'The accounts could not be read.' };
    renderCard();
    expect(screen.getByTestId('phil-board-package-gaps').textContent).toContain(
      'could not be read',
    );
    expect(approve().disabled).toBe(true);
  });

  it('refuses a month the Studio does not offer', () => {
    renderCard({ action: { ...ACTION, monthKey: '2026-09', monthLabel: 'September 2026' } });
    expect(screen.getByTestId('phil-board-package-gaps').textContent).toContain(
      'September 2026 is not one of the completed months',
    );
    expect(approve().disabled).toBe(true);
  });

  it('stays off in a read-only thread', () => {
    renderCard({ allowApprove: false });
    expect(approve().disabled).toBe(true);
  });

  it('prepares on the click with the same inputs the Studio door would use', async () => {
    mocks.prepare.mockResolvedValue({ saved: {}, issues: [] });
    renderCard();
    fireEvent.click(approve());
    await waitFor(() =>
      expect(screen.getByTestId('phil-board-package-receipt').textContent).toContain(
        'Nothing was sent',
      ),
    );
    expect(mocks.prepare).toHaveBeenCalledTimes(1);
    const arg = mocks.prepare.mock.calls[0][0];
    expect(arg.actorId).toBe('user-1');
    expect(arg.month.key).toBe('2026-08');
    expect(arg.cash).toEqual({ balance: 5400, asOf: '2026-09-20', currency: 'USD' });
  });

  it('dismisses without preparing', () => {
    renderCard();
    fireEvent.click(screen.getByTestId('phil-board-package-reject'));
    expect(mocks.prepare).not.toHaveBeenCalled();
    expect(screen.getByText('Dismissed. Nothing was prepared.')).toBeTruthy();
  });
});
