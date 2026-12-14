import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgAssertionRow, OrgRecordAssertionInput } from '@api';
import { ToastProvider } from '@components/ui/Toast';

const ws = vi.hoisted(() => ({ orgRecordModelV2Enabled: false }));
const updateNonprofit = vi.hoisted(() => vi.fn());
const logoSpy = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({
  listOrgRecordFacts: vi.fn(),
  recordFact: vi.fn(),
  closeFact: vi.fn(),
}));
vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => ws }));
vi.mock('@api', () => ({
  orgAssertionsApi: api,
  dashboardApi: { updateNonprofit: (...args: unknown[]) => updateNonprofit(...args) },
}));
vi.mock('./WorkspaceLogoField', () => ({
  WorkspaceLogoField: (props: unknown) => {
    logoSpy(props);
    return <div data-testid="l" />;
  },
}));
vi.mock('../report-standards', () => ({ ReportStandardsPanel: () => <div data-testid="r" /> }));
vi.mock('./useOrganizationIdentityForm', () => ({
  useOrganizationIdentityForm: () => ({
    draft: {
      name: 'Mind Light',
      executive_director_name: 'Jane',
      executive_director_email: 'j@mindlight.studio',
      contact_email: 'hi@mindlight.studio',
      contact_phone: '',
    },
    setField: vi.fn(),
    dirty: false,
    saving: false,
    saved: false,
    nameError: null,
    reset: vi.fn(),
    save: vi.fn(),
  }),
}));

import { OrganizationIdentityPanel } from './OrganizationIdentityPanel';

const row = (
  ov: Partial<OrgAssertionRow> & Pick<OrgAssertionRow, 'field_key' | 'value_scalar'>,
): OrgAssertionRow => ({
  id: `id-${ov.field_key}`,
  nonprofit_id: 'np-1',
  entity_domain: 'identity',
  value_structured: {},
  valid_from: null,
  valid_to: null,
  observed_at: '2026',
  recorded_at: '2026',
  source_system: 'wikidata',
  source_record_id: null,
  provided_or_inferred: 'inferred',
  verification_level: 'L2',
  confidence: 0.9,
  superseded_by: null,
  supersession_reason: null,
  ...ov,
});
const mount = () =>
  render(
    <ToastProvider>
      <OrganizationIdentityPanel
        nonprofit={{
          id: 'np-1',
          name: 'Mind Light',
          state: 'CA',
          legal_entity_type: '501(c)(3)',
          ntee_code: 'A20',
        }}
        canManage
      />
    </ToastProvider>,
  );
const pick = (lbl: string, match: RegExp | string) => {
  fireEvent.click(screen.getByLabelText(lbl));
  const opt = screen
    .getAllByRole('option')
    .find((e) =>
      typeof match === 'string'
        ? (e.textContent ?? '').includes(match)
        : match.test(e.textContent ?? ''),
    );
  if (!opt) throw new Error(`Missing ${String(match)}`);
  fireEvent.click(opt);
};
const typeIn = (lbl: string, value: string) =>
  fireEvent.change(screen.getByLabelText(lbl), { target: { value } });
const clickBtn = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const expectSaved = (fieldKey: string, valueScalar: string) =>
  waitFor(() =>
    expect(api.recordFact).toHaveBeenCalledWith(expect.objectContaining({ fieldKey, valueScalar })),
  );

describe('OrganizationIdentityPanel org record v2', () => {
  beforeEach(() => {
    ws.orgRecordModelV2Enabled = false;
    updateNonprofit.mockReset().mockResolvedValue({ error: null });
    logoSpy.mockReset();
    api.listOrgRecordFacts.mockReset().mockResolvedValue({ data: [], error: null });
    api.recordFact.mockReset().mockImplementation(async (i: OrgRecordAssertionInput) => ({
      data: row({
        entity_domain: i.entityDomain,
        field_key: i.fieldKey,
        value_scalar: i.valueScalar ?? '',
        value_structured: i.valueStructured ?? {},
        provided_or_inferred: 'provided',
        source_system: 'mindlight',
        valid_from: i.validFrom ?? null,
      }),
      error: null,
    }));
    api.closeFact.mockReset().mockResolvedValue({ data: [], error: null });
  });
  afterEach(cleanup);

  it('keeps v2 dark-gated off and retries error when enabled', async () => {
    mount();
    expect(screen.queryByText('Legal form & tax status')).toBeNull();
    expect(api.listOrgRecordFacts).not.toHaveBeenCalled();
    cleanup();
    ws.orgRecordModelV2Enabled = true;
    api.listOrgRecordFacts
      .mockResolvedValueOnce({ data: null, error: new Error('Network down') })
      .mockResolvedValueOnce({ data: [], error: null });
    mount();
    expect((await screen.findByRole('alert')).textContent).toContain('Network down');
    clickBtn(/try again/i);
    await screen.findByText('No annual snapshots recorded yet');
    expect(api.listOrgRecordFacts).toHaveBeenCalledTimes(2);
  });

  it('saves legal/inception, NTEE, governance, P585 snapshot, and validates/saves socials', async () => {
    ws.orgRecordModelV2Enabled = true;
    api.listOrgRecordFacts.mockResolvedValue({
      data: [
        row({ field_key: 'identity.wikidata_qid', value_scalar: 'Q12345' }),
        row({
          entity_domain: 'governance',
          field_key: 'governance.chief_executive',
          value_scalar: 'Alice',
          value_structured: { personName: 'Alice', startDate: '2021-01-01' },
          valid_from: '2021-01-01',
        }),
        row({
          id: 'p1',
          entity_domain: 'governance',
          field_key: 'governance.chief_executive',
          value_scalar: 'Prior',
          value_structured: { personName: 'Prior', startDate: '2018-01-01' },
          valid_from: '2018-01-01',
          valid_to: '2020-12-31',
        }),
      ],
      error: null,
    });
    mount();
    await screen.findByText('Wikidata Q12345');
    pick('Inception precision (P571)', 'Year and month');
    typeIn('Inception date', '2018-04');
    pick('Corporate legal form (P1454)', /CA Public Benefit Corp/);
    clickBtn('Save legal & status facts');
    await expectSaved('identity.legal_form', 'US-CA:public_benefit_corp');
    clickBtn(/Apply NTEE A20 match/i);
    await expectSaved('identity.icnpo_sector', '1');
    clickBtn('Prior tenures (1)');
    fireEvent.click(screen.getAllByRole('button', { name: 'Record transition' })[0]);
    typeIn('New chief executive', 'Bob');
    clickBtn('Confirm transition');
    await expectSaved('governance.chief_executive', 'Bob');
    typeIn('Fiscal year (P585)', '2024');
    typeIn('Total revenue (USD)', '410000');
    clickBtn('Add fiscal year snapshot');
    await expectSaved('financials.total_revenue@FY2024:audited', '410000');
    const xSave = screen.getAllByRole('button', { name: 'Save' })[0];
    api.recordFact.mockClear();
    typeIn('X (Twitter) handle or URL', 'https://x.com/intent/tweet');
    fireEvent.click(xSave);
    expect(screen.getByText('Enter a valid X (Twitter) handle or profile URL.')).toBeTruthy();
    expect(api.recordFact).not.toHaveBeenCalled();
    typeIn('X (Twitter) handle or URL', 'https://twitter.com/@MindLight?s=20');
    fireEvent.click(xSave);
    await expectSaved('identity.social.x', 'MindLight');
  });

  it('wires WorkspaceLogoField with canManage and onRefresh and renders FiscalYearField in Identity', async () => {
    const onRefresh = vi.fn();
    render(
      <ToastProvider>
        <OrganizationIdentityPanel
          nonprofit={{ id: 'np-1', name: 'Mind Light', fiscal_year_start_month: 7 }}
          canManage
          onRefresh={onRefresh}
        />
      </ToastProvider>,
    );

    expect(logoSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofit: expect.objectContaining({ id: 'np-1', name: 'Mind Light' }),
        canManage: true,
        onRefresh,
      }),
    );
    expect(await screen.findByLabelText('Fiscal year starts in')).toBeInTheDocument();
    pick('Fiscal year starts in', 'October');
    await waitFor(() =>
      expect(updateNonprofit).toHaveBeenCalledWith('np-1', { fiscal_year_start_month: 10 }),
    );
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
