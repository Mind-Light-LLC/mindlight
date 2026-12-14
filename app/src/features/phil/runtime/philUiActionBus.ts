import type { ToastApi } from '@components/ui/Toast';
import type { PhilUiAction } from './philEnvelope';
import { DASHBOARD_NAV_EVENT } from '@lib/dashboardNavigation';
import {
  PHIL_LAUNCH_INTEGRATION_EVENT,
  connectExpectationFor,
  connectShapeFor,
  dispatchIntegrationConnectLaunch,
  normalizeIntegrationProviderAlias,
  resolveIntegrationLauncherKey,
  type PhilIntegrationProviderKey,
  type PhilLaunchIntegrationDetail,
} from './philIntegrationLauncherBus';

export {
  dispatchDashboardTabNavigation,
  dispatchDashboardSettingsNavigation,
  dispatchDashboardFinancialsNavigation,
} from '@lib/dashboardNavigation';
export type {
  DashboardSettingsPanel,
  DashboardFinancialsSpendingPill,
} from '@lib/dashboardNavigation';

export {
  PHIL_LAUNCH_INTEGRATION_EVENT,
  connectExpectationFor,
  connectShapeFor,
  dispatchIntegrationConnectLaunch,
  normalizeIntegrationProviderAlias,
  resolveIntegrationLauncherKey,
  type PhilIntegrationProviderKey,
  type PhilLaunchIntegrationDetail,
};

export const PHIL_UI_ACTION_EVENT = DASHBOARD_NAV_EVENT;

/** Event Phil fires to open the composer's native file picker inline. */
export const PHIL_OPEN_FILE_UPLOAD_EVENT = 'phil:open-file-upload';

export type PhilOpenFileUploadDetail = {
  scope: 'grants' | 'financials' | 'donors' | 'knowledge' | 'general';
  accept: string | null;
};

const PHIL_UI_HANDOFF_KEY = 'mindlight_phil_ui_action_handoff';

type ExecutePhilUiActionOptions = {
  toast: Pick<ToastApi, 'error'>;
  setInput?: ((value: string) => void) | null;
  sendPrompt?:
    | ((payload: {
        prompt: string;
        sourceAction?: string | null;
        sourceContext?: Record<string, unknown> | null;
      }) => void | Promise<void>)
    | null;
};

const persistHandoff = (action: PhilUiAction) => {
  sessionStorage.setItem(
    PHIL_UI_HANDOFF_KEY,
    JSON.stringify({
      action,
      createdAt: new Date().toISOString(),
    }),
  );
};

export const consumePhilUiActionHandoff = <TAction extends PhilUiAction = PhilUiAction>(
  predicate: (action: PhilUiAction) => boolean,
): TAction | null => {
  try {
    const raw = sessionStorage.getItem(PHIL_UI_HANDOFF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { action?: PhilUiAction };
    if (!parsed?.action || !predicate(parsed.action)) return null;
    sessionStorage.removeItem(PHIL_UI_HANDOFF_KEY);
    return parsed.action as TAction;
  } catch {
    return null;
  }
};

export const getPhilUiActionTargetTab = (action: PhilUiAction): string => {
  if (action.type === 'navigate_mode') return action.modeKey;
  if (action.type === 'open_creation_flow') {
    if (action.entityKind === 'event') return 'events';
    if (action.entityKind === 'campaign') return 'campaigns';
    if (action.entityKind === 'grant') return 'grants:applications';
    return 'programs';
  }
  if (action.type === 'trigger_export') {
    if (action.exportKind === 'org_record') return 'settings:export-reports';
    if (action.exportKind === 'grant_spend_csv' || action.exportKind === 'board_package') {
      return 'financials:reporting';
    }
    return 'phil';
  }
  if (action.type === 'open_team_invite') return 'team';
  if (action.type === 'open_integration_connect') return 'settings:integrations';
  if (action.type === 'handoff_to_operator' || action.type === 'stage_standing_task') return 'phil';
  return 'phil';
};

const routeBlockedAction = (action: PhilUiAction, toast: Pick<ToastApi, 'error'>) => {
  const upgradePath = action.gate.upgradePath;
  if (upgradePath) {
    window.dispatchEvent(
      new CustomEvent(PHIL_UI_ACTION_EVENT, {
        detail: {
          action: {
            type: 'navigate_mode',
            label: 'Open Required Workspace',
            modeKey: upgradePath,
            gate: action.gate,
          },
        },
      }),
    );
  }
  toast.error(action.gate.reasonText);
};

export const executePhilUiAction = async (
  action: PhilUiAction,
  options: ExecutePhilUiActionOptions,
) => {
  if (action.gate.availability === 'blocked') {
    routeBlockedAction(action, options.toast);
    return false;
  }

  if (action.type === 'seed_followup') {
    if (action.submit && options.sendPrompt) {
      await options.sendPrompt({
        prompt: action.prompt,
        sourceAction: action.label,
      });
      return true;
    }
    options.setInput?.(action.prompt);
    return true;
  }

  if (action.type === 'handoff_to_operator') {
    if (options.sendPrompt) {
      await options.sendPrompt({
        prompt: action.prompt,
        sourceAction: action.label,
        sourceContext: action.sourceContext,
      });
      return true;
    }
    window.dispatchEvent(
      new CustomEvent('open-phil', {
        detail: {
          prompt: action.prompt,
          modeKey: 'phil',
          sourceContext: action.sourceContext,
        },
      }),
    );
    return true;
  }

  if (action.type === 'open_file_upload') {
    const detail: PhilOpenFileUploadDetail = {
      scope: action.scope ?? 'general',
      accept: action.accept ?? null,
    };
    window.dispatchEvent(new CustomEvent(PHIL_OPEN_FILE_UPLOAD_EVENT, { detail }));
    return true;
  }

  if (action.type === 'stage_standing_task') {
    if (options.sendPrompt) {
      await options.sendPrompt({
        prompt: action.prompt,
        sourceAction: action.label,
      });
      return true;
    }
    options.setInput?.(action.prompt);
    return true;
  }

  if (action.type === 'trigger_export' && action.exportKind === 'loi_docx') {
    const loiPrompt = 'Export this LOI draft as a Word (.docx) document.';
    if (options.sendPrompt) {
      await options.sendPrompt({
        prompt: loiPrompt,
        sourceAction: action.label,
      });
      return true;
    }
    options.setInput?.(loiPrompt);
    return true;
  }

  if (action.type === 'open_integration_connect') {
    const normalizedProvider = normalizeIntegrationProviderAlias(action.provider);
    const launched = dispatchIntegrationConnectLaunch(normalizedProvider, action.label);
    if (launched) return true;
    const normalizedAction: PhilUiAction = { ...action, provider: normalizedProvider };
    persistHandoff(normalizedAction);
    window.dispatchEvent(
      new CustomEvent(PHIL_UI_ACTION_EVENT, { detail: { action: normalizedAction } }),
    );
    return true;
  }

  persistHandoff(action);
  window.dispatchEvent(new CustomEvent(PHIL_UI_ACTION_EVENT, { detail: { action } }));
  return true;
};
