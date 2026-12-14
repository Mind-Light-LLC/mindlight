import React, { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { findStakeholderRoom } from '@api';
import {
  StakeholderSurfaceModals,
  StakeholderSurfaceStatusView,
  resolveStakeholderDisciplineStyle,
} from './StakeholderSurfaceModals';
import { EMPTY_STAKEHOLDER_BUNDLE } from './stakeholderCardProjections';

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    permission: vi.fn(),
    partial: vi.fn(),
  }),
}));

describe('StakeholderSurfaceModals', () => {
  it('resolves beneficiary room and evening custom-workspace discipline styles and renders status fallbacks', () => {
    const benStyle = resolveStakeholderDisciplineStyle({
      kind: 'beneficiary',
      roomKey: 'appointments',
      scene: 'morning',
      displayOrgName: 'Household',
      customWorkspaces: [],
    }) as Record<string, string>;
    expect(benStyle['--wg-accent']).toBe('#f4703a');

    const eveningCustom = resolveStakeholderDisciplineStyle({
      kind: 'corporate',
      roomKey: 'home',
      scene: 'evening',
      displayOrgName: 'Acme',
      customWorkspaceId: 'cw-1',
      customWorkspaces: [
        {
          id: 'cw-1',
          workspaceScopeId: 'corp-1',
          scopeKind: 'corporate',
          slug: 'gold-room',
          label: 'Gold Room',
          iconName: 'Calendar',
          colorId: 'gold',
          sourceMode: 'blank',
          schemaColumns: [],
          provenanceSummary: 'Custom',
          sortOrder: 0,
          createdBy: 'u-1',
          createdAt: '2026-12-08T00:00:00.000Z',
          updatedAt: '2026-12-08T00:00:00.000Z',
        },
      ],
    }) as Record<string, string>;
    expect(eveningCustom['--wg-accent']).toBeTruthy();

    const onRetry = vi.fn();
    const { rerender } = render(
      <StakeholderSurfaceStatusView
        loading
        roomLabel="Home"
        disciplineStyle={{}}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByTestId('stakeholder-workspace-loading')).toBeInTheDocument();

    rerender(
      <StakeholderSurfaceStatusView
        loading={false}
        errorMessage="Timed out"
        roomLabel="Home"
        disciplineStyle={{}}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByTestId('stakeholder-workspace-error')).toHaveTextContent('Timed out');

    const room = findStakeholderRoom('beneficiary', 'home')!;
    const onReset = vi.fn().mockResolvedValue(undefined);
    render(
      <StakeholderSurfaceModals
        kind="beneficiary"
        scopeId="org:preview:beneficiary"
        targetNonprofitId="mind-light-test-nonprofit"
        testOrgPreviewSampleMode
        showSetup
        orgProfileReady={false}
        philRole="beneficiary"
        displayOrgName="Household"
        activeRoom={room}
        bundle={EMPTY_STAKEHOLDER_BUNDLE}
        visibleCards={[]}
        trayEntries={[]}
        surfaceRef={createRef()}
        arranging
        openCard={null}
        inspectorTab="pdf"
        popupFilter={undefined}
        publishModalOpen={false}
        onNotifySuccess={vi.fn()}
        onConnectIntegrations={vi.fn()}
        onPreviewCsv={vi.fn()}
        onUpdateCardLayout={vi.fn()}
        onPersistLayouts={onReset}
        onCloseArranging={vi.fn()}
        onAskPhil={vi.fn()}
        onClosePopup={vi.fn()}
        onSwitchCard={vi.fn()}
        onHoldApproved={vi.fn()}
        onRelaySent={vi.fn()}
        onOpenGridPublisher={vi.fn()}
        onClosePublisher={vi.fn()}
        onPublished={vi.fn()}
      />,
    );
    expect(screen.getByTestId('beneficiary-portal-section')).toBeInTheDocument();
    expect(screen.getByTestId('grid-tray')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});
