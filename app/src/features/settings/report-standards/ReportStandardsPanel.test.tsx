import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReportStandardsPanel } from './ReportStandardsPanel';

vi.mock('@api', () => ({
  dashboardApi: { updateNonprofit: vi.fn(async () => ({ error: null })) },
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));
vi.mock('@hooks/useReportData', () => ({
  default: () => ({ data: { donations: [{}, {}], grants: [], team: [] }, loading: false }),
}));

const ORG = {
  id: 'aa8145c3',
  name: 'Riverbend Community Kitchen',
  mailing_address: '412 River Road, Suite 2',
  city: 'Riverbend',
  state: 'CO',
  postal_code: '80401',
  contact_phone: '(303) 555-0142',
  theme_color: 'ocean',
  report_standards: { preparer: { name: 'A. Rivera', title: 'Finance Manager' } },
};

describe('ReportStandardsPanel', () => {
  it('renders the groups, the letterhead preview and the archive', () => {
    render(<ReportStandardsPanel nonprofit={{ ...ORG, ein: '00-0000000' }} />);
    expect(screen.getByRole('heading', { name: 'Report standards' })).toBeInTheDocument();
    for (const title of ['Letterhead', 'Brand on paper'])
      expect(screen.getByText(title)).toBeInTheDocument();
    const preview = screen.getByTestId('letterhead-preview');
    expect(
      within(preview).getByText(/412 River Road, Suite 2, Riverbend, CO 80401/),
    ).toBeInTheDocument();
    expect(within(preview).getAllByText(/EIN 00-0000000/).length).toBeGreaterThan(0);
    expect(within(preview).getByText(/Prepared by/)).toHaveTextContent(
      'A. Rivera, Finance Manager',
    );
    expect(within(preview).getByText(/Section 501\(c\)\(3\)/)).toBeInTheDocument();
  });

  it('withholds the tax-exempt line without an EIN', () => {
    render(<ReportStandardsPanel nonprofit={{ ...ORG, ein: null }} />);
    expect(
      screen.getByText(/receipts and statements print without the 501\(c\)\(3\) line/),
    ).toBeInTheDocument();
    const preview = screen.getByTestId('letterhead-preview');
    expect(within(preview).queryByText(/501\(c\)\(3\)/)).not.toBeInTheDocument();
  });

  it('updates the preview from the draft and surfaces the save bar', async () => {
    const user = userEvent.setup();
    render(<ReportStandardsPanel nonprofit={{ ...ORG, ein: '00-0000000' }} />);
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Legal name on documents'), 'Riverbend Kitchen, Inc.');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    const preview = screen.getByTestId('letterhead-preview');
    expect(within(preview).getAllByText(/Riverbend Kitchen, Inc\./).length).toBeGreaterThan(0);
  });

  it('points at the editors that own the name, logo and website', async () => {
    const user = userEvent.setup();
    const onOpenPanel = vi.fn();
    render(
      <ReportStandardsPanel nonprofit={{ ...ORG, ein: '00-0000000' }} onOpenPanel={onOpenPanel} />,
    );
    expect(screen.getByLabelText('Phone')).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Website')).toHaveAttribute('readonly');
    await user.click(screen.getAllByRole('button', { name: 'Change it in Organization.' })[0]);
    expect(onOpenPanel).toHaveBeenCalledWith('organization-profile');
  });

  it('is read-only for a member who cannot manage the organization', () => {
    render(<ReportStandardsPanel nonprofit={{ ...ORG, ein: '00-0000000' }} canManage={false} />);
    expect(screen.getByText('Only an administrator can change these.')).toBeInTheDocument();
    expect(screen.getByLabelText('EIN')).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Mailing address')).toHaveAttribute('readonly');
  });

  it('renders the approval defaults, the footer toggles and the archive', () => {
    render(<ReportStandardsPanel nonprofit={{ ...ORG, ein: '00-0000000' }} />);
    for (const title of [
      'Who prepares, reviews and signs',
      'Footer and disclosures',
      'Data archive',
    ])
      expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByText(/2 gifts, 0 grants, 0 team members/)).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Estimates labeled' })).toBeChecked();
  });

  it('says the tax-exempt line is not printing without an EIN', () => {
    render(<ReportStandardsPanel nonprofit={{ ...ORG, ein: null }} />);
    expect(screen.getByText(/Not printing: no EIN on file/)).toBeInTheDocument();
  });

  it('writes a reviewer into the preview before it is saved', async () => {
    const user = userEvent.setup();
    render(<ReportStandardsPanel nonprofit={{ ...ORG, ein: '00-0000000' }} />);
    await user.type(screen.getByLabelText('Reviewed by'), 'M. Okafor');
    const preview = screen.getByTestId('letterhead-preview');
    expect(within(preview).getByText(/Reviewed by/)).toHaveTextContent('M. Okafor');
  });

  it('disables the switches for a member who cannot manage the organization', () => {
    render(<ReportStandardsPanel nonprofit={{ ...ORG, ein: '00-0000000' }} canManage={false} />);
    expect(screen.getByRole('switch', { name: 'Estimates labeled' })).toBeDisabled();
  });
});
