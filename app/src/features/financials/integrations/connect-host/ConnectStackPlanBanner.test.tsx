import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  ConnectStackPlanBanner,
  mergeCsvProgressIntoReadiness,
  resolveStackPlanSpecs,
} from './ConnectStackPlanBanner';
import { consumeConnectStackSearchParam } from './useConnectLauncher';

describe('ConnectStackPlanBanner and stack URL helpers', () => {
  it('consumes ?connectStack= from window.location.search and cleans query param via history.replaceState', () => {
    const origUrl = window.location.pathname + window.location.search;
    window.history.replaceState(
      {},
      '',
      '/dashboard?connectStack=quickbooks:mirrored,salesforce:adopted&tab=grants',
    );
    const replaceSpy = vi.spyOn(window.history, 'replaceState');

    const items = consumeConnectStackSearchParam();
    expect(items).toEqual([
      {
        providerKey: 'quickbooks',
        providerName: 'QuickBooks',
        domain: 'qbo.intuit.com',
        custody: 'mirrored',
      },
      {
        providerKey: 'salesforce',
        providerName: 'Salesforce',
        domain: 'salesforce.com',
        custody: 'adopted',
      },
    ]);
    expect(replaceSpy).toHaveBeenCalledWith(expect.anything(), '', '/dashboard?tab=grants');
    expect(window.location.search).toBe('?tab=grants');

    replaceSpy.mockRestore();
    window.history.replaceState({}, '', origUrl || '/');
  });

  it('resolves catalog and custom stack specs, merges CSV progress into readiness, and toggles catalog view', () => {
    const specs = resolveStackPlanSpecs([
      {
        providerKey: 'quickbooks',
        providerName: 'QuickBooks',
        domain: 'qbo.intuit.com',
        custody: 'mirrored',
      },
      {
        providerKey: 'custom_case_tool',
        providerName: 'Custom Case Tool',
        domain: 'customcase.org',
        custody: 'adopted',
      },
    ]);
    expect(specs.map((s) => s.key)).toEqual(['quickbooks', 'custom_case_tool']);
    expect(specs[1]?.abbr).toBe('CU');

    const merged = mergeCsvProgressIntoReadiness(
      {},
      {
        apricot: {
          provider: 'apricot',
          providerName: 'Apricot',
          status: 'running',
          rowsProcessed: 6000,
          totalRows: 60000,
          sliceIndex: 3,
          totalSlices: 30,
          quarantinedCount: 2,
          custody: 'adopted',
        },
      },
    );
    expect(merged.apricot).toMatchObject({
      status: 'syncing',
      syncRunStatus: 'running',
      syncedCounts: { records: 6000 },
      sourceTotals: { records: 60000 },
      sliceIndex: 3,
      estimatedSlices: 30,
      quarantinedCount: 2,
      custody: 'adopted',
    });

    const previewMerged = mergeCsvProgressIntoReadiness(
      {},
      {
        quickbooks: {
          provider: 'quickbooks',
          providerName: 'QuickBooks',
          status: 'validated_preview_only',
          persisted: false,
          persistedRowCount: 0,
          rowsProcessed: 42,
          totalRows: 42,
          sliceIndex: 1,
          totalSlices: 1,
          quarantinedCount: 0,
        },
      },
    );
    expect(previewMerged.quickbooks).toMatchObject({
      connected: false,
      status: 'validated_preview_only',
      syncRunStatus: 'validated_preview_only',
      syncedCounts: { records: 0 },
      sourceTotals: { records: 42 },
    });

    const onToggle = vi.fn();
    render(
      <ConnectStackPlanBanner
        items={[
          {
            providerKey: 'quickbooks',
            providerName: 'QuickBooks',
            domain: 'qbo.intuit.com',
            custody: 'mirrored',
          },
          {
            providerKey: 'monday',
            providerName: 'Monday.com',
            domain: 'monday.com',
            custody: 'adopted',
          },
        ]}
        showAllTools={false}
        onToggleShowAll={onToggle}
        custodyByKey={{ quickbooks: 'mirrored', monday: 'adopted' }}
      />,
    );
    expect(screen.getByTestId('connect-stack-plan-banner')).toHaveTextContent('Your Stack Plan');
    expect(screen.getByTestId('connect-stack-plan-banner')).toHaveTextContent(
      '1 Live Mirror, 1 Port & Adopt',
    );
    fireEvent.click(screen.getByTestId('connect-stack-show-all-btn'));
    expect(onToggle).toHaveBeenCalledOnce();
  });
});
