import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UniversalToolBridgeModal } from './UniversalToolBridgeModal';

const api = vi.hoisted(() => ({
  previewModelIntake: vi.fn(),
  commitCanonicalIntake: vi.fn(),
  previewConnectorSpecSynthesis: vi.fn(),
  confirmConnectorSpecSynthesis: vi.fn(),
  connectProvider: vi.fn(),
  syncConnector: vi.fn(),
}));

vi.mock('@api', () => ({
  integrationsApi: api,
}));

describe('UniversalToolBridgeModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('previews a CSV export, allows editing column mappings, and reports a validated preview when persisted is false', async () => {
    api.previewModelIntake.mockResolvedValue({
      data: {
        matchedProfileKey: 'submittable_grants',
        provenance: 'authored_profile',
        proposedProfile: {
          rules: [
            { sourceHeader: 'Grant Name', canonicalField: 'title' },
            { sourceHeader: 'Funder', canonicalField: 'funder_name' },
          ],
        },
      },
      error: null,
    });
    api.commitCanonicalIntake.mockResolvedValue({
      data: {
        confirmed: true,
        persisted: false,
        persistedRowCount: 0,
        status: 'validated_preview_only',
        counts: { grants: 2 },
      },
      error: null,
    });

    const onComplete = vi.fn();
    render(<UniversalToolBridgeModal nonprofitId="np-1" onComplete={onComplete} />);

    const fileInput = screen.getByLabelText('Upload CSV export');
    const csvContent = 'Grant Name,Funder\nYouth Arts,CAC\nSTEM Lab,NSF';
    const file = new File([csvContent], 'grants.csv', { type: 'text/csv' });
    Object.defineProperty(file, 'text', {
      value: () => Promise.resolve(csvContent),
    });

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(api.previewModelIntake).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofitId: 'np-1',
          headers: ['Grant Name', 'Funder'],
          domain: 'grant',
        }),
      );
    });

    expect(screen.getByText(/Profile: submittable_grants/i)).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /Commit to Canonical Record/i }),
    ).not.toBeInTheDocument();

    const funderSelect = screen.getByLabelText('Map Funder');
    fireEvent.change(funderSelect, { target: { value: 'status' } });

    fireEvent.click(
      screen.getByRole('button', { name: /Validate Canonical Mapping \(Preview Only\)/i }),
    );

    await waitFor(() => {
      expect(api.commitCanonicalIntake).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofitId: 'np-1',
          domain: 'grant',
          profile: expect.objectContaining({
            rules: [
              { sourceHeader: 'Grant Name', canonicalField: 'title' },
              { sourceHeader: 'Funder', canonicalField: 'status' },
            ],
          }),
        }),
      );
    });

    const statusBanner = await screen.findByRole('status');
    expect(statusBanner).toHaveTextContent(
      'Validated against the canonical schema (preview only, no rows written yet): 2 grants. Use the live CSV importer or a connected sync to persist rows until finance-orchestrator intake persistence is wired.',
    );
    expect(statusBanner.textContent).not.toMatch(/Committed to canonical record/i);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('fails closed to unpersisted preview notice if persisted is omitted or persistedRowCount is zero, and reports saved only when rows were written', async () => {
    api.previewModelIntake.mockResolvedValue({
      data: {
        matchedProfileKey: 'donor_csv',
        provenance: 'authored_profile',
        proposedProfile: {
          rules: [{ sourceHeader: 'Donor Name', canonicalField: 'name' }],
        },
      },
      error: null,
    });
    api.commitCanonicalIntake.mockResolvedValueOnce({
      data: { counts: {} },
      error: null,
    });

    const onComplete = vi.fn();
    render(<UniversalToolBridgeModal nonprofitId="np-1" onComplete={onComplete} />);

    const fileInput = screen.getByLabelText('Upload CSV export');
    const csvContent = 'Donor Name\nAda Lovelace';
    const file = new File([csvContent], 'donors.csv', { type: 'text/csv' });
    Object.defineProperty(file, 'text', {
      value: () => Promise.resolve(csvContent),
    });

    fireEvent.change(fileInput, { target: { files: [file] } });

    const validateBtn = await screen.findByRole('button', {
      name: /Validate Canonical Mapping \(Preview Only\)/i,
    });
    fireEvent.click(validateBtn);

    const firstStatus = await screen.findByRole('status');
    expect(firstStatus).toHaveTextContent(
      'Validated against the canonical schema (preview only, no rows written yet): 1 grant rows.',
    );
    expect(onComplete).not.toHaveBeenCalled();

    api.commitCanonicalIntake.mockResolvedValueOnce({
      data: { persisted: true, persistedRowCount: 0, counts: { grants: 1 } },
      error: null,
    });
    fireEvent.click(validateBtn);

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'Validated against the canonical schema (preview only, no rows written yet): 1 grants.',
      );
    });
    expect(screen.getByRole('status').textContent).not.toMatch(/Committed to canonical record/i);
    expect(onComplete).not.toHaveBeenCalled();

    api.commitCanonicalIntake.mockResolvedValueOnce({
      data: { persisted: true, counts: { grants: 1 } },
      error: null,
    });
    fireEvent.click(validateBtn);

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Saved to canonical record: 1 grants.');
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('validates a dynamic ConnectorSpec, confirms it with human approval, and starts a live sync', async () => {
    api.previewConnectorSpecSynthesis.mockResolvedValue({
      data: { valid: true, confirmed: false },
      error: null,
    });
    api.confirmConnectorSpecSynthesis.mockResolvedValue({
      data: { valid: true, confirmed: true, connectorId: 'conn-gb' },
      error: null,
    });
    api.connectProvider.mockResolvedValue({ data: { connected: true }, error: null });
    api.syncConnector.mockResolvedValue({ data: { synced: true }, error: null });

    const onComplete = vi.fn();
    render(<UniversalToolBridgeModal nonprofitId="np-1" onComplete={onComplete} />);

    fireEvent.click(screen.getByRole('button', { name: /Live API Spec Synthesis/i }));

    const slugInput = screen.getByLabelText('Provider Slug');
    fireEvent.change(slugInput, { target: { value: 'donorbox' } });

    const confirmBtn = screen.getByRole('button', { name: /Confirm Spec & Connect/i });
    expect(confirmBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Validate Spec/i }));

    await waitFor(() => {
      expect(api.previewConnectorSpecSynthesis).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofitId: 'np-1',
          provider: 'donorbox',
        }),
      );
    });

    expect(confirmBtn).toBeEnabled();

    fireEvent.change(screen.getByLabelText('API Key'), { target: { value: 'dbox_live_123' } });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(api.confirmConnectorSpecSynthesis).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofitId: 'np-1',
          provider: 'donorbox',
        }),
      );
    });

    expect(api.connectProvider).toHaveBeenCalledWith({
      nonprofitId: 'np-1',
      provider: 'donorbox',
      apiKey: 'dbox_live_123',
    });
    expect(api.syncConnector).toHaveBeenCalledWith({
      nonprofitId: 'np-1',
      provider: 'donorbox',
      fullSync: true,
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Saved confirmed ConnectorSpec for donorbox and started live sync.',
    );
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('auto-populates Submittable and Zeffy defaults and renders a 3-row Aside browser session preview before confirmation', async () => {
    api.previewConnectorSpecSynthesis.mockResolvedValue({
      data: {
        provider: 'submittable',
        captureSource: 'aside_browser',
        sampleRecords: [
          {
            _entity: 'grant_application',
            external_id: 'sub-guid-1',
            opportunity_title: 'California Youth Arts',
            amount_requested: 25000,
          },
          {
            _entity: 'grant_application',
            external_id: 'sub-guid-2',
            opportunity_title: 'Community Music Lab',
            amount_requested: 15000,
          },
          {
            _entity: 'grant_application',
            external_id: 'sub-guid-3',
            opportunity_title: 'Bay Area Film Residency',
            amount_requested: 40000,
          },
        ],
        requiresHumanConfirmation: true,
        confirmed: false,
      },
      error: null,
    });
    api.confirmConnectorSpecSynthesis.mockResolvedValue({
      data: {
        provider: 'submittable',
        confirmed: true,
        connectorId: 'conn-submittable',
      },
      error: null,
    });

    const onComplete = vi.fn();
    render(<UniversalToolBridgeModal nonprofitId="np-1" onComplete={onComplete} />);

    fireEvent.click(screen.getByRole('button', { name: /Live API Spec Synthesis/i }));

    fireEvent.change(screen.getByLabelText('Capture Source'), {
      target: { value: 'aside_browser' },
    });
    fireEvent.change(screen.getByLabelText('Provider Slug'), {
      target: { value: 'submittable' },
    });

    expect(screen.getByLabelText('Allowlisted Vendor HTTPS Base URL')).toHaveValue(
      'https://submittable-api.submittable.com',
    );
    expect(screen.getByLabelText('Endpoint Path')).toHaveValue('/v4/submissions');

    const samplePayloadText = JSON.stringify({
      items: [
        {
          submissionId: 'sub-guid-1',
          projectTitle: 'California Youth Arts',
          requestedAmount: '25000',
        },
      ],
    });
    fireEvent.change(screen.getByLabelText('Sample Payload JSON (Aside or Probe)'), {
      target: { value: samplePayloadText },
    });

    fireEvent.click(screen.getByRole('button', { name: /Validate Spec/i }));

    await waitFor(() => {
      expect(api.previewConnectorSpecSynthesis).toHaveBeenCalledWith({
        nonprofitId: 'np-1',
        provider: 'submittable',
        baseUrl: 'https://submittable-api.submittable.com',
        captureSource: 'aside_browser',
        samplePayload: {
          items: [
            {
              submissionId: 'sub-guid-1',
              projectTitle: 'California Youth Arts',
              requestedAmount: '25000',
            },
          ],
        },
      });
    });

    const previewBox = await screen.findByTestId('spec-sample-preview');
    expect(previewBox).toHaveTextContent('3-Row Canonical Mapping Preview (aside_browser)');
    expect(previewBox).toHaveTextContent('California Youth Arts');
    expect(previewBox).toHaveTextContent('Community Music Lab');
    expect(previewBox).toHaveTextContent('Bay Area Film Residency');

    fireEvent.click(screen.getByRole('button', { name: /Confirm Spec & Connect/i }));

    await waitFor(() => {
      expect(api.confirmConnectorSpecSynthesis).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofitId: 'np-1',
          provider: 'submittable',
          captureSource: 'aside_browser',
        }),
      );
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
