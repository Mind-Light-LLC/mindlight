import { describe, expect, it, vi } from 'vitest';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../lam';
import { validateTaskAction } from '../lam';
import { PHIL_LAUNCH_INTEGRATION_EVENT } from '../runtime/philUiActionBus';
import {
  PHIL_LAUNCH_VAULT_LOGIN_EVENT,
  type PhilLaunchVaultLoginDetail,
} from '../runtime/stagedCommitAction';
import { toPhilSchemaCardModel } from './schema-cards/schemaCardTypes';
import {
  applySchemaEditsToTaskActions,
  buildConnectorSetupActions,
  createSchemaCardRendererProps,
  isSchemaArchetypeCard,
  readExplicitSchemaArchetype,
  type ConnectorSetupActionResult,
  type PhilSchemaFieldDescriptor,
  type PhilSchemaFieldModel,
  type SchemaCardBridgeOptions,
} from './philSchemaCardBridge';

const NAV_STEP: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Open financials',
  actionKind: 'navigate',
  target: 'financials',
  args: { label: 'Open Financials' },
  risk: 'read_only',
};

const COMMIT_STEP: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 1,
  intent: 'Stage payment proposal',
  actionKind: 'assistant_action',
  target: 'grant-create',
  args: { payee: 'Old Payee', amount: 1200, expedited: false, untouched: 'keep-me' },
  risk: 'commits_on_approve',
};

const FORM_PATCH_STEP: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 2,
  intent: 'Patch intake form',
  actionKind: 'form_patch',
  target: 'domain_intake',
  args: { patch: { payee: 'Old Payee', existingOnly: 'stay' } },
  risk: 'draft',
};

describe('philSchemaCardBridge', () => {
  it('recognizes explicit schema card archetypes and preserves legacy PhilCards', () => {
    expect(
      isSchemaArchetypeCard({
        id: 'c1',
        kind: 'form',
        title: 'Staged',
        data: { archetype: 'staged_proposal' },
      }),
    ).toBe(true);
    expect(
      isSchemaArchetypeCard({
        id: 'c2',
        kind: 'summary',
        title: 'Table',
        data: { schemaArchetype: 'data_table' },
      }),
    ).toBe(true);
    expect(
      readExplicitSchemaArchetype({
        id: 'c3',
        kind: 'draft',
        title: 'Diff',
        data: { archetype: 'DOCUMENT_DIFF' },
      }),
    ).toBe('document_diff');
    expect(
      readExplicitSchemaArchetype({
        id: 'c4',
        kind: 'cta',
        title: 'Connector',
        data: { archetype: 'connector_setup' },
      }),
    ).toBe('connector_setup');

    // Legacy cards without explicit archetype stay false.
    expect(isSchemaArchetypeCard({ id: 'l1', kind: 'form', title: 'Legacy form' })).toBe(false);
    expect(isSchemaArchetypeCard({ id: 'l2', kind: 'draft', title: 'Legacy draft' })).toBe(false);
    expect(
      isSchemaArchetypeCard({
        id: 'l3',
        kind: 'summary',
        title: 'Unknown archetype',
        data: { archetype: 'not_a_schema_archetype' },
      }),
    ).toBe(false);
  });

  it('coerces string, number, and boolean edits into TaskActionV1 args without mutating inputs', () => {
    const descriptor: PhilSchemaFieldDescriptor = { key: 'expedited', inputType: 'boolean' };
    const fields: PhilSchemaFieldModel[] = [
      { key: 'payee', label: 'Payee', type: 'text' },
      { key: 'amount', inputType: 'number' },
      descriptor,
      { key: 'missingFromEdits', inputType: 'text' },
    ];
    const originalArgsSnapshot = structuredClone(COMMIT_STEP.args);

    const patched = applySchemaEditsToTaskActions(
      [NAV_STEP, COMMIT_STEP, FORM_PATCH_STEP],
      {
        payee: '  Harbor Property Mgmt  ',
        amount: '2450.75',
        expedited: 'true',
        undeclaredKey: 'ignored',
      },
      fields,
    );

    // Navigate step is untouched.
    expect(patched[0]).toBe(NAV_STEP);
    // Assistant action receives coerced args while preserving unrelated keys.
    expect(patched[1].args).toEqual({
      payee: 'Harbor Property Mgmt',
      amount: 2450.75,
      expedited: true,
      untouched: 'keep-me',
    });
    // form_patch updates args.patch so LAM validation stays valid.
    expect(patched[2].args).toEqual({
      patch: {
        payee: 'Harbor Property Mgmt',
        amount: 2450.75,
        expedited: true,
        existingOnly: 'stay',
      },
    });
    expect(validateTaskAction(patched[2]).ok).toBe(true);
    // Original action was not mutated.
    expect(COMMIT_STEP.args).toEqual(originalArgsSnapshot);

    // Blank or non-finite numeric strings do not overwrite valid numbers with NaN.
    const blankNumeric = applySchemaEditsToTaskActions(
      [COMMIT_STEP],
      { amount: '   ', expedited: 'false' },
      fields,
    );
    expect(blankNumeric[0].args.amount).toBe(1200);
    expect(blankNumeric[0].args.expedited).toBe(false);
  });

  it('stages vault login or returns fallback navigation for connector_setup cards', () => {
    const card: PhilCard = {
      id: 'conn-apricot',
      kind: 'cta',
      title: 'Connect Apricot',
      summary: 'Sync case records.',
      data: {
        archetype: 'connector_setup',
        room: 'programs',
        connectorKey: 'apricot',
        connectorLabel: 'Apricot',
        scopes: ['Participants', 'Enrollments'],
      },
    };
    const model = toPhilSchemaCardModel(card);

    // Without a mounted host listener, vaultStaged is false and fallbackAction targets settings:integrations.
    const unmounted: ConnectorSetupActionResult = buildConnectorSetupActions(
      'apricot',
      model,
      card,
    );
    expect(unmounted.vaultStaged).toBe(false);
    expect(unmounted.vaultDetail?.providerKey).toBe('apricot');
    expect(unmounted.vaultDetail?.domain).toBe('apricot.socialsolutions.com');
    expect(unmounted.fallbackAction?.target).toBe('settings:integrations');

    // With a mounted PHIL_LAUNCH_VAULT_LOGIN_EVENT listener acknowledging the event, vaultStaged is true.
    const received: PhilLaunchVaultLoginDetail[] = [];
    const onVault = (event: Event) => {
      const detail = (event as CustomEvent<PhilLaunchVaultLoginDetail>).detail;
      detail.handled = true;
      received.push(detail);
    };
    window.addEventListener(PHIL_LAUNCH_VAULT_LOGIN_EVENT, onVault);
    try {
      const mounted = buildConnectorSetupActions('apricot', model, card);
      expect(mounted.vaultStaged).toBe(true);
      expect(received).toHaveLength(1);
      expect(received[0].providerName).toBe('Apricot');
    } finally {
      window.removeEventListener(PHIL_LAUNCH_VAULT_LOGIN_EVENT, onVault);
    }

    // With an inline integration launcher handling QuickBooks, vaultStaged is true directly.
    const onInline = (event: Event) => {
      (event as CustomEvent<{ handled?: boolean }>).detail.handled = true;
    };
    window.addEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onInline);
    try {
      const qbRes = buildConnectorSetupActions('qbo', model, card);
      expect(qbRes.vaultStaged).toBe(true);
      expect(qbRes.vaultDetail?.providerKey).toBe('quickbooks');
    } finally {
      window.removeEventListener(PHIL_LAUNCH_INTEGRATION_EVENT, onInline);
    }
  });

  it('builds renderer bridge props honoring allowApply and connector_setup handoff', () => {
    const opts: SchemaCardBridgeOptions = {
      card: {
        id: 'bridge-1',
        kind: 'cta',
        title: 'Connect Submittable',
        data: { archetype: 'connector_setup', connectorKey: 'submittable' },
      },
      allowApply: true,
      onNavigate: vi.fn(),
    };
    const props = createSchemaCardRendererProps(opts);
    expect(props.allowConfirm).toBe(true);
    expect(typeof props.onConnect).toBe('function');
  });
});
