import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fetchAiModeMock = vi.fn(async () => 'managed' as const);
const saveAiModeMock = vi.fn(async (_id: string, next: string) => next);
const fetchPlainMock = vi.fn(async () => false);
const savePlainMock = vi.fn(async (_id: string, next: boolean) => next);
const fetchQualityMock = vi.fn(async () => true);
const saveQualityMock = vi.fn(async (_id: string, next: boolean) => next);
const saveConsentMock = vi.fn(async (_id: string, next: boolean) => ({
  enabled: next,
  preferencesDeleted: 0,
}));
const listFlagsMock = vi.fn(async () => ({
  data: [{ flag_key: 'phil.training_consent', enabled: false }],
  error: null,
}));
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  DEFAULT_PHIL_PLAIN_MODE_ENABLED: false,
  DEFAULT_PHIL_QUALITY_REVIEW_ENABLED: true,
  PHIL_TRAINING_CONSENT_FLAG: 'phil.training_consent',
  isDeploymentPlainModeLocked: () => false,
  fetchPhilWorkspaceAiMode: (...args: unknown[]) => fetchAiModeMock(...(args as [])),
  savePhilWorkspaceAiMode: (id: string, next: string) => saveAiModeMock(id, next),
  readLocalByokConfig: () => null,
  saveLocalByokConfig: vi.fn(),
  clearLocalByokConfig: vi.fn(),
  byokProviderDisplayLabel: () => 'Claude',
  fetchPhilPlainMode: (...args: unknown[]) => fetchPlainMock(...(args as [])),
  savePhilPlainMode: (id: string, next: boolean) => savePlainMock(id, next),
  fetchPhilQualityReview: (...args: unknown[]) => fetchQualityMock(...(args as [])),
  savePhilQualityReview: (id: string, next: boolean) => saveQualityMock(id, next),
  savePhilTrainingConsent: (id: string, next: boolean) => saveConsentMock(id, next),
}));

vi.mock('@api/domains/orgFeatureFlags', () => ({
  listOrgFeatureFlags: (...args: unknown[]) => listFlagsMock(...(args as [])),
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: toastSuccess, error: toastError, info: vi.fn() }),
}));

vi.mock('@features/verification', () => ({
  TextPhilCard: () => <div data-testid="text-phil-card">Verify phone</div>,
}));

vi.mock('@features/phil', () => ({
  PhilSettingsAgentAccess: ({ nonprofitId }: { nonprofitId: string }) => (
    <div data-testid="phil-agent-access">MCP for {nonprofitId}</div>
  ),
  PhilMcpQuickConnect: ({ mcpUrl }: { mcpUrl: string }) => (
    <div data-testid="phil-mcp-quick-connect">{mcpUrl}</div>
  ),
}));

vi.mock('./skills/OrgSkillsSection', () => ({
  OrgSkillsSection: ({ nonprofitId, canManage }: { nonprofitId?: string; canManage?: boolean }) => (
    <div data-testid="org-skills-section">
      Skills:{nonprofitId}:{String(Boolean(canManage))}
    </div>
  ),
}));

import PhilAISettings from './PhilAISettings';
import { AgentManager } from './components/phil-ai/AgentManager';
import {
  CalibrationPanel,
  type CalibrationPanelProps,
} from './components/phil-ai/CalibrationPanel';
import { GovernancePanel, type GovernancePanelProps } from './components/phil-ai/GovernancePanel';
import { SettingsTabList } from './components/settingsUi';
import { SettingsTabList as DirectSettingsTabList } from './components/settingsUi/SettingsTabList';
import { usePhilUiSettings } from './hooks/usePhilUiSettings';

describe('PhilAISettings simplified panel', () => {
  afterEach(() => {
    cleanup();
    toastSuccess.mockClear();
    toastError.mockClear();
  });

  it('renders only phone access, custom skills, MCP agent access, and workspace privacy toggles without fake switches', async () => {
    render(<PhilAISettings nonprofit={{ id: 'org-1' }} canManageOrganizationSettings />);

    expect(screen.getByRole('heading', { name: 'Phil' })).toBeInTheDocument();
    expect(screen.getByTestId('text-phil-card')).toBeInTheDocument();
    expect(screen.getByTestId('org-skills-section')).toHaveTextContent('Skills:org-1:true');
    expect(screen.getByTestId('phil-agent-access')).toHaveTextContent('MCP for org-1');
    expect(screen.getByTestId('ai-mode-option-managed')).toBeInTheDocument();
    expect(screen.getByTestId('ai-mode-option-byok')).toBeInTheDocument();
    expect(screen.getByTestId('ai-mode-option-mcp_only')).toBeInTheDocument();
    expect(screen.getByTestId('ai-mode-option-plain')).toBeInTheDocument();

    const plainSwitch = await screen.findByRole('switch', { name: 'Plain Mode (disable Phil AI)' });
    const qualitySwitch = await screen.findByRole('switch', { name: 'Phil quality review' });
    const trainingSwitch = await screen.findByRole('switch', { name: 'Phil training consent' });
    await waitFor(() => expect(plainSwitch).not.toBeDisabled());
    await waitFor(() => expect(qualitySwitch).not.toBeDisabled());
    await waitFor(() => expect(trainingSwitch).not.toBeDisabled());

    fireEvent.click(plainSwitch);
    await waitFor(() => expect(savePlainMock).toHaveBeenCalledWith('org-1', true));

    fireEvent.click(qualitySwitch);
    await waitFor(() => expect(saveQualityMock).toHaveBeenCalledWith('org-1', false));

    fireEvent.click(trainingSwitch);
    await waitFor(() => expect(saveConsentMock).toHaveBeenCalledWith('org-1', true));

    // Fake legacy switches and nested tabs are absent
    expect(screen.queryByRole('switch', { name: 'Phil on iMessage' })).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Short-term memory' })).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('keeps parked calibration modules typed while retired from the live panel', () => {
    const calProps: CalibrationPanelProps | null = null;
    const govProps: GovernancePanelProps | null = null;
    expect(typeof AgentManager).toBe('function');
    expect(typeof CalibrationPanel).toBe('function');
    expect(typeof GovernancePanel).toBe('function');
    expect(typeof SettingsTabList).toBe('function');
    expect(DirectSettingsTabList).toBe(SettingsTabList);
    expect(typeof usePhilUiSettings).toBe('function');
    expect(calProps).toBeNull();
    expect(govProps).toBeNull();
  });
});
