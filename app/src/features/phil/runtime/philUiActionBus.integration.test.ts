import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  dispatchIntegrationConnectLaunch,
  resolveIntegrationLauncherKey,
  normalizeIntegrationProviderAlias,
  PHIL_LAUNCH_INTEGRATION_EVENT,
  PHIL_OPEN_FILE_UPLOAD_EVENT,
  PHIL_UI_ACTION_EVENT,
  connectShapeFor,
  connectExpectationFor,
  executePhilUiAction,
  getPhilUiActionTargetTab,
  type PhilIntegrationProviderKey,
  type PhilLaunchIntegrationDetail,
  type PhilOpenFileUploadDetail,
} from './philUiActionBus';

/**
 * The bug these cover: dispatchIntegrationConnectLaunch used to return true as
 * soon as the provider NAME resolved, whether or not anything was listening.
 * Its caller does `if (launched) return true`, skipping the Settings fallback,
 * so with IntegrationsTab deferred from the nav there was no listener and
 * Phil's "Connect QuickBooks" button was a silent no-op that reported success.
 */

const listeners: Array<(e: Event) => void> = [];

function mountLauncher(onProvider?: (p: string) => void) {
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<PhilLaunchIntegrationDetail>).detail;
    if (!detail?.provider) return;
    detail.handled = true;
    onProvider?.(detail.provider);
  };
  window.addEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, handler);
  listeners.push(handler);
}

afterEach(() => {
  while (listeners.length) {
    window.removeEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, listeners.pop()!);
  }
});

describe('resolveIntegrationLauncherKey', () => {
  it('maps the labels Phil actually says', () => {
    expect(resolveIntegrationLauncherKey('QuickBooks')).toBe('quickbooks');
    expect(resolveIntegrationLauncherKey('bank')).toBe('plaid');
    expect(resolveIntegrationLauncherKey('Stripe')).toBe('stripe');
  });

  it('returns null for a provider with no inline launcher', () => {
    expect(resolveIntegrationLauncherKey('carrier pigeon')).toBeNull();
    expect(resolveIntegrationLauncherKey(null)).toBeNull();
  });
});

describe('dispatchIntegrationConnectLaunch', () => {
  it('reports FALSE when no launcher is mounted, so the caller can fall back', () => {
    // The regression. Before the fix this returned true into an empty room.
    expect(dispatchIntegrationConnectLaunch('QuickBooks', 'Connect QuickBooks')).toBe(false);
  });

  it('reports true only once a launcher has taken the event', () => {
    const seen: string[] = [];
    mountLauncher((p) => seen.push(p));
    expect(dispatchIntegrationConnectLaunch('QuickBooks', 'Connect QuickBooks')).toBe(true);
    expect(seen).toEqual(['quickbooks']);
  });

  it('still reports false for an unknown provider even with a launcher mounted', () => {
    mountLauncher();
    expect(dispatchIntegrationConnectLaunch('carrier pigeon')).toBe(false);
  });

  it('acknowledges synchronously, before any async connect work begins', () => {
    // Dispatch is synchronous, which is the only reason an acknowledgement
    // flag can work at all. If the listener deferred its ack to a microtask
    // the dispatcher would read false and wrongly fall back.
    mountLauncher();
    expect(dispatchIntegrationConnectLaunch('bank')).toBe(true);
  });
});

describe('provider coverage (step 1)', () => {
  it('resolves every CRM, ledger, card, grant, and spec-driven provider the launcher reaches', () => {
    const expectedMappings: ReadonlyArray<readonly [string, PhilIntegrationProviderKey]> = [
      ['Bloomerang', 'bloomerang'],
      ['DonorPerfect', 'donorperfect'],
      ['Donor Perfect', 'donorperfect'],
      ['Kindful', 'kindful'],
      ['Neon CRM', 'neoncrm'],
      ['Blackbaud', 'blackbaud'],
      ["Raiser's Edge", 'blackbaud'],
      ['Financial Edge', 'financialedge'],
      ['Blackbaud Financial Edge NXT', 'financialedge'],
      ['fenxt', 'financialedge'],
      ['HubSpot', 'hubspot'],
      ['Donorbox', 'donorbox'],
      ['Ramp', 'ramp'],
      ['Brex', 'brex'],
      ['Givebutter', 'givebutter'],
      ['givebutter-crm', 'givebutter-crm'],
      ['Zeffy', 'zeffy'],
      ['Submittable', 'submittable'],
      ['Eventbrite', 'eventbrite'],
      ['MailerLite', 'mailerlite'],
      ['Jotform', 'jotform'],
    ];
    for (const [label, key] of expectedMappings) {
      expect(resolveIntegrationLauncherKey(label)).toBe(key);
    }
  });

  it('still resolves the original five', () => {
    expect(resolveIntegrationLauncherKey('QuickBooks')).toBe('quickbooks');
    expect(resolveIntegrationLauncherKey('qb')).toBe('quickbooks');
    expect(resolveIntegrationLauncherKey('bank')).toBe('plaid');
    expect(resolveIntegrationLauncherKey('Stripe')).toBe('stripe');
    expect(resolveIntegrationLauncherKey('Salesforce')).toBe('salesforce');
    expect(resolveIntegrationLauncherKey('Little Green Light')).toBe('littlegreenlight');
  });

  it('does not false-match substrings on short provider names like Ramp', () => {
    expect(resolveIntegrationLauncherKey('onramp program')).toBeNull();
  });
});

describe('connect shape (step 3)', () => {
  const redirectProviders: readonly PhilIntegrationProviderKey[] = [
    'quickbooks',
    'stripe',
    'salesforce',
    'blackbaud',
    'financialedge',
    'hubspot',
  ];

  const modalProviders: readonly PhilIntegrationProviderKey[] = [
    'plaid',
    'littlegreenlight',
    'bloomerang',
    'donorperfect',
    'kindful',
    'neoncrm',
    'donorbox',
    'ramp',
    'brex',
    'givebutter',
    'givebutter-crm',
    'zeffy',
    'submittable',
    'eventbrite',
    'mailerlite',
    'jotform',
  ];

  it('maps OAuth redirect providers to redirect and API-key / Link providers to modal', () => {
    for (const key of redirectProviders) {
      expect(connectShapeFor(key)).toBe('redirect');
    }
    for (const key of modalProviders) {
      expect(connectShapeFor(key)).toBe('modal');
    }
  });

  it('never promises an external redirect consent screen for an in-place API-key modal', () => {
    for (const key of modalProviders) {
      const expectation = connectExpectationFor(key);
      expect(expectation).not.toMatch(/consent screen|new page/i);
      expect(expectation).toMatch(/right here/i);
    }
  });

  it('warns that a redirect leaves the page', () => {
    for (const key of redirectProviders) {
      expect(connectExpectationFor(key)).toMatch(/new page/i);
    }
  });

  it('routes open_integration_connect actions straight to PhilConnectHost when mounted', async () => {
    const launched: string[] = [];
    mountLauncher((provider) => launched.push(provider));
    const ok = await executePhilUiAction(
      {
        type: 'open_integration_connect',
        label: 'Connect Submittable',
        provider: 'Submittable',
        gate: { availability: 'available', reasonText: '' },
      },
      { toast: { error: vi.fn() } },
    );
    expect(ok).toBe(true);
    expect(launched).toEqual(['submittable']);
  });
});

const AVAILABLE_GATE = {
  activityKey: 'phil.action',
  availability: 'available' as const,
  reasonCode: 'ok',
  reasonText: '',
  upgradePath: null,
  requestAccessHint: null,
};

describe('workspace action bus execution', () => {
  it('dispatches phil:open-file-upload on open_file_upload', async () => {
    const seen: PhilOpenFileUploadDetail[] = [];
    const onUpload = (event: Event) => {
      seen.push((event as CustomEvent<PhilOpenFileUploadDetail>).detail);
    };
    window.addEventListener(PHIL_OPEN_FILE_UPLOAD_EVENT, onUpload);
    try {
      const ok = await executePhilUiAction(
        {
          type: 'open_file_upload',
          label: 'Upload files here',
          scope: 'grants',
          accept: '.pdf,.docx',
          gate: AVAILABLE_GATE,
        },
        { toast: { error: vi.fn() } },
      );
      expect(ok).toBe(true);
      expect(seen).toEqual([{ scope: 'grants', accept: '.pdf,.docx' }]);
    } finally {
      window.removeEventListener(PHIL_OPEN_FILE_UPLOAD_EVENT, onUpload);
    }
  });

  it('normalizes Google Drive and Microsoft 365/Outlook/OneDrive aliases and hands off to settings:integrations', async () => {
    expect(normalizeIntegrationProviderAlias('google')).toBe('googledrive');
    expect(normalizeIntegrationProviderAlias('Google Drive')).toBe('googledrive');
    expect(normalizeIntegrationProviderAlias('outlook')).toBe('sharepoint');
    expect(normalizeIntegrationProviderAlias('onedrive')).toBe('sharepoint');
    expect(normalizeIntegrationProviderAlias('microsoft365')).toBe('sharepoint');
    expect(normalizeIntegrationProviderAlias('sharepoint')).toBe('sharepoint');
    expect(resolveIntegrationLauncherKey('googledrive')).toBeNull();
    expect(resolveIntegrationLauncherKey('onedrive')).toBeNull();

    const navActions: unknown[] = [];
    const onNav = (event: Event) => {
      navActions.push((event as CustomEvent<{ action: unknown }>).detail.action);
    };
    window.addEventListener(PHIL_UI_ACTION_EVENT, onNav);
    try {
      await executePhilUiAction(
        {
          type: 'open_integration_connect',
          label: 'Connect OneDrive',
          provider: 'onedrive',
          gate: AVAILABLE_GATE,
        },
        { toast: { error: vi.fn() } },
      );
      expect(navActions).toEqual([
        expect.objectContaining({
          type: 'open_integration_connect',
          provider: 'sharepoint',
        }),
      ]);
      expect(
        getPhilUiActionTargetTab({
          type: 'open_integration_connect',
          label: 'Connect OneDrive',
          provider: 'sharepoint',
          gate: AVAILABLE_GATE,
        }),
      ).toBe('settings:integrations');
    } finally {
      window.removeEventListener(PHIL_UI_ACTION_EVENT, onNav);
    }
  });

  it('sends prompt immediately on stage_standing_task and loi_docx export, and routes exports and grant creation', async () => {
    const sendPrompt = vi.fn().mockResolvedValue(undefined);
    await executePhilUiAction(
      {
        type: 'stage_standing_task',
        label: 'Watch deadlines weekly',
        prompt: 'Monitor grant deadlines every Monday.',
        gate: AVAILABLE_GATE,
      },
      { toast: { error: vi.fn() }, sendPrompt },
    );
    expect(sendPrompt).toHaveBeenCalledWith({
      prompt: 'Monitor grant deadlines every Monday.',
      sourceAction: 'Watch deadlines weekly',
    });

    sendPrompt.mockClear();
    await executePhilUiAction(
      {
        type: 'trigger_export',
        label: 'Export LOI Word doc',
        exportKind: 'loi_docx',
        gate: AVAILABLE_GATE,
      },
      { toast: { error: vi.fn() }, sendPrompt },
    );
    expect(sendPrompt).toHaveBeenCalledTimes(1);

    expect(
      getPhilUiActionTargetTab({
        type: 'trigger_export',
        label: 'Grant spend CSV',
        exportKind: 'grant_spend_csv',
        gate: AVAILABLE_GATE,
      }),
    ).toBe('financials:reporting');
    expect(
      getPhilUiActionTargetTab({
        type: 'trigger_export',
        label: 'Board package',
        exportKind: 'board_package',
        gate: AVAILABLE_GATE,
      }),
    ).toBe('financials:reporting');
    expect(
      getPhilUiActionTargetTab({
        type: 'trigger_export',
        label: 'Export org record',
        exportKind: 'org_record',
        gate: AVAILABLE_GATE,
      }),
    ).toBe('settings:export-reports');
    expect(
      getPhilUiActionTargetTab({
        type: 'open_creation_flow',
        label: 'Start grant application',
        entityKind: 'grant',
        presentation: 'full_screen',
        prefill: {},
        gate: AVAILABLE_GATE,
      }),
    ).toBe('grants:applications');
  });
});
