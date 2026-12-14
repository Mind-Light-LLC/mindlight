import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BoardPacksOverview from './BoardPacksOverview';

const listMock = vi.hoisted(() => vi.fn());

vi.mock('@api', () => ({
  orgReportArtifactsApi: {
    list: listMock,
  },
}));

describe('BoardPacksOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listMock.mockResolvedValue({
      data: [
        {
          id: 'pack-q3',
          title: 'Q3 board pack',
          version: 2,
          lifecycle_state: 'reviewed',
          updated_at: '2026-09-28T12:00:00Z',
        },
      ],
      hasMore: false,
      error: null,
    });
  });

  it('renders Next pack with Phil draft and sign-offs alongside Past packs and letterhead note', async () => {
    const onOpenReport = vi.fn();
    render(
      <BoardPacksOverview
        nonprofit={{
          id: 'org-1',
          name: 'Mind Light Test Nonprofit',
          report_standards: {
            reviewer: { name: 'M. Okafor', title: 'Treasurer' },
            signer: { name: 'D. Pujara', title: 'Executive Director' },
          },
        }}
        nonprofitId="org-1"
        onOpenReport={onOpenReport}
        now={new Date('2026-10-15T12:00:00Z')}
      />,
    );

    expect(screen.getByRole('region', { name: 'Next pack' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Past packs' })).toBeInTheDocument();
    expect(screen.getByText('Treasurer sign-off')).toBeInTheDocument();
    expect(screen.getByText(/M\. Okafor \(Treasurer\) approves/)).toBeInTheDocument();
    expect(screen.getByText('Narrative, executive director')).toBeInTheDocument();
    expect(screen.getByText('Letterhead, signers and footer')).toBeInTheDocument();

    expect(await screen.findByText('Q3 board pack')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(onOpenReport).toHaveBeenCalledWith('pack-q3');
  });

  it('shows an error alert when past packs fail to load instead of claiming zero packs', async () => {
    listMock.mockResolvedValueOnce({
      data: [],
      hasMore: false,
      error: { code: 'retry', message: 'Saved packs unavailable.' },
    });

    render(<BoardPacksOverview nonprofit={{ id: 'org-1' }} nonprofitId="org-1" />);
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Saved packs unavailable.'),
    );
    expect(screen.queryByText('No saved board packs yet')).toBeNull();
  });
});
