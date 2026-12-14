/**
 * Bridge between live `PhilCardRenderer` and composable schema cards
 * (`PhilSchemaCardRenderer`), governed `TaskActionV1` parameter patching, and
 * workspace Vault / integration connect handoff.
 *
 * Pure helpers + event-bus connector handoff. Zero `.css` files, zero raw hex,
 * zero `any`, zero em dashes.
 */

import type { PhilCard, PhilCardField } from '@/types/philEnvelope';
import { TASK_ACTION_SCHEMA_VERSION, type TaskActionV1 } from '../lam';
import { dispatchIntegrationConnectLaunch } from '../runtime/philUiActionBus';
import {
  PHIL_LAUNCH_VAULT_LOGIN_EVENT,
  parseStagedVaultLogin,
  resolveVaultConnectorSlug,
  type PhilLaunchVaultLoginDetail,
} from '../runtime/stagedCommitAction';
import { splitCardActions } from './philCardActions';
import type { PhilSchemaCardRendererProps } from './schema-cards/PhilSchemaCardRenderer';
import type {
  PhilSchemaCardModel,
  SchemaCardArchetype,
  SchemaCardFieldMap,
  SchemaCardFieldValue,
} from './schema-cards/schemaCardTypes';

const EXPLICIT_SCHEMA_ARCHETYPES: ReadonlySet<string> = new Set<SchemaCardArchetype>([
  'staged_proposal',
  'data_table',
  'document_diff',
  'connector_setup',
]);

export interface PhilSchemaFieldDescriptor {
  key: string;
  type?: PhilCardField['type'] | 'boolean';
  inputType?: PhilCardField['type'] | 'boolean';
}

export type PhilSchemaFieldModel = PhilCardField | PhilSchemaFieldDescriptor;

export interface ConnectorSetupActionResult {
  vaultStaged: boolean;
  fallbackAction: TaskActionV1 | null;
  vaultDetail: PhilLaunchVaultLoginDetail | null;
}

export interface SchemaCardBridgeOptions {
  card: PhilCard;
  allowApply: boolean;
  onApplyActions?: (actions: TaskActionV1[], card: PhilCard) => void | Promise<void>;
  onNavigate?: (action: TaskActionV1, card: PhilCard) => void | Promise<void>;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readExplicitSchemaArchetype(card: PhilCard): SchemaCardArchetype | null {
  if (!isPlainRecord(card.data)) return null;
  const candidate = card.data.archetype ?? card.data.schemaArchetype;
  if (typeof candidate !== 'string') return null;
  const normalized = candidate.trim().toLowerCase();
  return EXPLICIT_SCHEMA_ARCHETYPES.has(normalized) ? (normalized as SchemaCardArchetype) : null;
}

/**
 * True ONLY when `card.data` carries an explicit valid schema archetype
 * (`staged_proposal`, `data_table`, `document_diff`, `connector_setup`).
 * Legacy `PhilCard`s without `data.archetype` / `data.schemaArchetype` stay
 * on `PhilCardRenderer`'s legacy path with 100% backward compatibility.
 */
export function isSchemaArchetypeCard(card: PhilCard): boolean {
  return readExplicitSchemaArchetype(card) !== null;
}

function coerceEditedValue(
  raw: SchemaCardFieldValue,
  field: PhilSchemaFieldModel,
): { ok: true; value: SchemaCardFieldValue } | { ok: false } {
  const inputKind =
    ('inputType' in field && field.inputType ? field.inputType : field.type) ?? 'text';

  if (inputKind === 'number') {
    if (typeof raw === 'number') {
      return Number.isFinite(raw) ? { ok: true, value: raw } : { ok: false };
    }
    const trimmed = String(raw).trim();
    if (trimmed.length === 0) return { ok: false };
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? { ok: true, value: parsed } : { ok: false };
  }

  if (inputKind === 'boolean' || inputKind === 'checkbox') {
    if (typeof raw === 'boolean') return { ok: true, value: raw };
    return { ok: true, value: String(raw).trim().toLowerCase() === 'true' };
  }

  return { ok: true, value: String(raw).trim() };
}

/**
 * Pure helper returning a new `TaskActionV1[]` where human-edited values from
 * a schema card are coerced by field input type and merged into each
 * non-navigate `TaskActionV1` (`args.patch` for `form_patch`, `args` otherwise).
 */
export function applySchemaEditsToTaskActions(
  actions: readonly TaskActionV1[],
  editedValues: Readonly<Record<string, SchemaCardFieldValue>>,
  fields: readonly PhilSchemaFieldModel[],
): TaskActionV1[] {
  const patch: Record<string, SchemaCardFieldValue> = {};
  for (const field of fields) {
    const key = field.key.trim();
    if (!key || !Object.prototype.hasOwnProperty.call(editedValues, key)) continue;
    const raw = editedValues[key];
    if (raw === undefined) continue;
    const coerced = coerceEditedValue(raw, field);
    if (coerced.ok) patch[key] = coerced.value;
  }

  const patchKeys = Object.keys(patch);
  return actions.map((action) => {
    if (
      patchKeys.length === 0 ||
      action.actionKind === 'navigate' ||
      action.actionKind === 'fetch_context'
    ) {
      return action;
    }
    if (action.actionKind === 'form_patch') {
      const prevPatch = isPlainRecord(action.args?.patch) ? action.args.patch : {};
      return {
        ...action,
        args: { patch: { ...prevPatch, ...patch } },
      };
    }
    const prevArgs = isPlainRecord(action.args) ? action.args : {};
    return {
      ...action,
      args: { ...prevArgs, ...patch },
    };
  });
}

function makeSettingsIntegrationsAction(): TaskActionV1 {
  return {
    taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
    stepIndex: 0,
    intent: 'Open Settings, Integrations',
    actionKind: 'navigate',
    target: 'settings:integrations',
    args: { label: 'Open Settings, Integrations' },
    risk: 'read_only',
  };
}

/**
 * Resolves and dispatches a live workspace connector setup handoff (inline
 * OAuth/modal launcher or `PHIL_LAUNCH_VAULT_LOGIN_EVENT`), returning whether
 * the workspace host handled it plus a governed navigation fallback action.
 */
export function buildConnectorSetupActions(
  connectorKey: string,
  model: PhilSchemaCardModel,
  card: PhilCard,
): ConnectorSetupActionResult {
  const { navigations } = splitCardActions(card.actions);
  const rawKey = (connectorKey.trim() || model.connector?.connectorKey || '').trim();
  const slug = rawKey ? resolveVaultConnectorSlug(rawKey) : '';
  const stackDefault = slug
    ? parseStagedVaultLogin(
        null,
        `https://mindlight.studio/dashboard?connectStack=${encodeURIComponent(slug)}`,
      )
    : null;
  const rawDomain =
    isPlainRecord(card.data) && typeof card.data.domain === 'string'
      ? card.data.domain.trim().toLowerCase()
      : '';
  const providerName =
    model.connector?.connectorLabel?.trim() || stackDefault?.providerName || slug;
  const domain = rawDomain || stackDefault?.domain || (slug ? `${slug}.com` : '');
  const scopeSummary =
    model.connector && model.connector.scopes.length > 0
      ? `Scopes: ${model.connector.scopes.join(', ')}`
      : null;

  const staged = slug
    ? parseStagedVaultLogin({
        kind: 'platform_vault_login',
        providerKey: slug,
        providerName,
        domain,
        syncSummary: model.summary ?? scopeSummary,
        destinationTab: model.room ?? undefined,
        custody: stackDefault?.custody,
      })
    : null;

  const fallbackAction: TaskActionV1 | null =
    navigations[0]?.action ??
    (slug || model.connector?.connectorLabel ? makeSettingsIntegrationsAction() : null);

  if (!staged) {
    return { vaultStaged: false, fallbackAction, vaultDetail: null };
  }

  const vaultDetail: PhilLaunchVaultLoginDetail = {
    providerKey: staged.providerKey,
    providerName: staged.providerName,
    domain: staged.domain,
    syncSummary: staged.syncSummary,
    initialView: 'login',
    ...(staged.custody ? { custody: staged.custody } : {}),
    handled: false,
  };

  let vaultStaged = false;
  if (typeof window !== 'undefined') {
    const launchedInline = dispatchIntegrationConnectLaunch(
      staged.providerKey,
      staged.providerName,
    );
    if (launchedInline) {
      vaultStaged = true;
      vaultDetail.handled = true;
    } else {
      window.dispatchEvent(new CustomEvent(PHIL_LAUNCH_VAULT_LOGIN_EVENT, { detail: vaultDetail }));
      vaultStaged = vaultDetail.handled === true;
    }
  }

  return { vaultStaged, fallbackAction, vaultDetail };
}

export function createSchemaCardRendererProps({
  card,
  allowApply,
  onApplyActions,
  onNavigate,
}: SchemaCardBridgeOptions): Omit<PhilSchemaCardRendererProps, 'card' | 'data-testid'> {
  const archetype = readExplicitSchemaArchetype(card);
  const { navigations, approveActions, editActions, watchActions } = splitCardActions(card.actions);
  const commitOrEditActions = [...approveActions, ...editActions, ...watchActions];
  const allowConfirm = Boolean(allowApply && (onApplyActions || archetype === 'connector_setup'));

  const shouldOfferConfirm =
    archetype !== 'connector_setup' &&
    (archetype === 'data_table'
      ? commitOrEditActions.length > 0
      : commitOrEditActions.length > 0 || Boolean(onApplyActions));

  const onConfirm = shouldOfferConfirm
    ? (values: SchemaCardFieldMap, model: PhilSchemaCardModel) => {
        if (!onApplyActions) return undefined;
        const fields: PhilSchemaFieldModel[] =
          model.diff && !model.fields.some((f) => f.key === 'afterText')
            ? [...model.fields, { key: 'afterText', type: 'textarea' }]
            : model.fields;
        const patched = applySchemaEditsToTaskActions(commitOrEditActions, values, fields);
        return onApplyActions(patched, card);
      }
    : undefined;

  const onConnect =
    archetype === 'connector_setup'
      ? async (connectorKey: string, model: PhilSchemaCardModel) => {
          if (commitOrEditActions.length > 0 && onApplyActions) {
            const patched = applySchemaEditsToTaskActions(commitOrEditActions, { connectorKey }, [
              { key: 'connectorKey', inputType: 'text' },
              ...model.fields,
            ]);
            await onApplyActions(patched, card);
            return;
          }
          const res = buildConnectorSetupActions(connectorKey, model, card);
          if (!res.vaultStaged && res.fallbackAction && onNavigate) {
            await onNavigate(res.fallbackAction, card);
          }
        }
      : undefined;

  const mappedNavigate = onNavigate
    ? (action: TaskActionV1, navCard: PhilCard) => {
        const matched =
          navigations.find((n) => n.action === action || n.target === action.target)?.action ??
          action;
        return onNavigate(matched, navCard);
      }
    : undefined;

  return {
    allowConfirm,
    onConfirm,
    onConnect,
    onNavigate: mappedNavigate,
  };
}
