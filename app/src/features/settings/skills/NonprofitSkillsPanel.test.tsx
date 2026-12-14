import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { AlertDialogProvider } from '@components/ui/AlertDialog';
import { ConfirmDialogProvider } from '@components/ui/ConfirmDialog';
import { accessBadge, riskLabel } from './skillBadges';

// PhilSettingsIntegrations (composed inside NonprofitSkillsPanel) needs the
// mid-screen alert/confirm dialog providers to be present in the tree.
const renderWithDialogProviders = (ui: ReactElement) =>
  render(
    <AlertDialogProvider>
      <ConfirmDialogProvider>{ui}</ConfirmDialogProvider>
    </AlertDialogProvider>,
  );

// PhilSettingsIntegrations + the website-import card (composed in Section 2)
// call the intelligence API on mount; partially stub the barrel so those reads
// resolve empty without a live backend, while every other `@api` export the
// composed phil barrel needs stays real.
vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const intelligenceApi = (actual.intelligenceApi ?? {}) as Record<string, unknown>;
  return {
    ...actual,
    intelligenceApi: {
      ...intelligenceApi,
      listPhilApiKeys: vi.fn().mockResolvedValue({ data: { keys: [] }, error: null }),
      listPhilWebhookSubscriptions: vi
        .fn()
        .mockResolvedValue({ data: { subscriptions: [] }, error: null }),
      suggestWebsiteImportSite: vi.fn().mockResolvedValue({
        suggestion: { suggestedUrl: null, source: 'none', confidence: 0 },
        error: null,
      }),
      queueWebsiteImportProgramDrafts: vi.fn(),
    },
  };
});

// The developer portal section reads org feature flags through react-query; it has
// its own tests, so it is stubbed here to keep this panel test provider-free.
vi.mock('@features/developers', () => ({
  DevelopersSettingsSection: ({ nonprofitId }: { nonprofitId?: string }) => (
    <div data-testid="developers-section">{nonprofitId ?? ''}</div>
  ),
}));

import { NonprofitSkillsPanel } from './NonprofitSkillsPanel';

describe('skillBadges', () => {
  it('marks reads as read-only and writes as draftable', () => {
    expect(accessBadge('read').label).toBe('Reads data');
    expect(accessBadge('write').label).toBe('Can draft changes');
  });

  it('labels each risk class', () => {
    expect(riskLabel('read_only')).toBe('No approval needed');
    expect(riskLabel('commits_on_approve')).toBe('Saves on approval');
    expect(riskLabel('draft')).toBe('Confirmed in chat');
  });
});

describe('NonprofitSkillsPanel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders the command-center sections without static workspace skill rows', () => {
    renderWithDialogProviders(
      <NonprofitSkillsPanel
        nonprofit={{ id: 'np-1', name: 'Test Org' }}
        onBack={() => undefined}
        canManage
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Skills' })).toBeTruthy();
    expect(screen.getByText('What Phil can do')).toBeTruthy();
    expect(screen.getByText('Your data and access')).toBeTruthy();
    expect(screen.getByText('Website import')).toBeTruthy();
    expect(screen.getByText(/build your own skills/i)).toBeTruthy();
  });

  it('shows a read-only notice when the member cannot manage settings', () => {
    renderWithDialogProviders(
      <NonprofitSkillsPanel
        nonprofit={{ id: 'np-1' }}
        onBack={() => undefined}
        canManage={false}
      />,
    );

    expect(screen.getByText(/requires an organization administrator/i)).toBeTruthy();
  });
});
