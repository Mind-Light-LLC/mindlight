import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GrantPipelineCard from './GrantPipelineCard';

const prepareGrantPipeline = vi.fn();
vi.mock('./prepareGrantPipeline', () => ({
  prepareGrantPipeline: (...args: unknown[]) => prepareGrantPipeline(...args),
}));
vi.mock('@contexts/AuthContext', () => ({
  useAuthSession: () => ({ user: { id: '11111111-1111-4111-8111-111111111111' } }),
}));

const ORG = {
  id: 'org-1',
  name: 'Riverbend Community Kitchen',
  report_standards: {
    preparer: { name: 'A. Rivera', title: 'Finance Manager' },
    reviewer: { name: 'M. Okafor', title: 'Treasurer' },
  },
};
function saved(issues: string[] = []) {
  return {
    issues,
    saved: {
      artifactId: 'art-4',
      nonprofitId: 'org-1',
      checkpointId: 'req-1',
      version: 1,
      savedAt: '2026-09-22T15:00:00Z',
      actorId: '11111111-1111-4111-8111-111111111111',
      doc: {
        type: 'doc',
        content: [],
        attrs: {
          reporting: {
            title: 'Grant pipeline, as of September 22, 2026',
            metrics: [{}, {}, {}, {}, {}, {}],
          },
        },
      },
    },
  };
}
const props = { nonprofit: ORG, currency: 'USD', now: new Date('2026-09-22T12:00:00Z') };

beforeEach(() => {
  prepareGrantPipeline.mockReset();
});

describe('GrantPipelineCard', () => {
  it('says the report is as of today and names the people from Report standards', () => {
    render(<GrantPipelineCard {...props} />);
    expect(screen.getByRole('region', { name: 'Grant pipeline status' })).toBeInTheDocument();
    expect(screen.getByText(/as of September 22, 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Prepared by A\. Rivera, reviewed by M\. Okafor/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prepare pipeline report' })).not.toBeDisabled();
  });

  it('prepares as of today and reports the saved version with its gaps', async () => {
    const user = userEvent.setup();
    prepareGrantPipeline.mockResolvedValue(
      saved(['1 open grant carries no deadline and sorts last: Undated one.']),
    );
    render(<GrantPipelineCard {...props} />);
    await user.click(screen.getByRole('button', { name: 'Prepare pipeline report' }));
    await waitFor(() =>
      expect(
        screen.getByText(/Saved version 1: Grant pipeline, as of September 22, 2026/),
      ).toBeInTheDocument(),
    );
    const input = prepareGrantPipeline.mock.calls[0][0] as {
      asOf: string;
      actorId: string;
      currency: string;
    };
    expect(input).toMatchObject({
      asOf: '2026-09-22',
      actorId: '11111111-1111-4111-8111-111111111111',
      currency: 'USD',
    });
    expect(
      screen.getByText(/6 figures linked to records, 1 gap to read before it leaves/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Undated one/)).toBeInTheDocument();
  });

  it('opens the saved report through the door it is given, and reports a refusal', async () => {
    const user = userEvent.setup();
    const onOpenReport = vi.fn();
    prepareGrantPipeline.mockResolvedValueOnce(saved());
    render(<GrantPipelineCard {...props} onOpenReport={onOpenReport} />);
    await user.click(screen.getByRole('button', { name: 'Prepare pipeline report' }));
    await user.click(await screen.findByRole('button', { name: 'Open in the Studio' }));
    expect(onOpenReport).toHaveBeenCalledWith('art-4');
    prepareGrantPipeline.mockRejectedValueOnce(new Error('The grants could not be read.'));
    await user.click(screen.getByRole('button', { name: 'Prepare pipeline report' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The grants could not be read.');
    expect(screen.getByRole('button', { name: 'Prepare pipeline report' })).not.toBeDisabled();
  });
});
