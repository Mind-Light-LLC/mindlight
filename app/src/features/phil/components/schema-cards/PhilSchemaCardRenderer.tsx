/**
 * Composable review primitives for Phil schema cards (`StagedProposalCard`,
 * `DataTableCard`, `DocumentDiffCard`, `ConnectorSetupCard`) and unified
 * `PhilSchemaCardRenderer` dispatcher.
 *
 * Governance invariant: rendering executes nothing. Every state change or
 * external navigation is delegated to explicit human callbacks (`onConfirm`,
 * `onConnect`, `onNavigate`, `onFieldChange`).
 *
 * Zero `.css` files, zero raw hex literals, zero `any`, zero em dashes.
 */

import React from 'react';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';
import { createSchemaCardRendererProps, isSchemaArchetypeCard } from '../philSchemaCardBridge';
import { SchemaCardFrame } from './SchemaCardFrame';
import { SchemaEditableField } from './SchemaEditableField';
import {
  DataTableCard,
  DocumentDiffCard,
  useEditableSchemaValues,
  type DataTableCardProps,
  type DocumentDiffCardProps,
  type SchemaCardSharedProps,
} from './SchemaCardViews';
import { toPhilSchemaCardModel, type PhilSchemaCardModel } from './schemaCardTypes';

export { DataTableCard, DocumentDiffCard };
export type { DataTableCardProps, DocumentDiffCardProps, SchemaCardSharedProps };

export interface StagedProposalCardProps extends SchemaCardSharedProps {
  model: PhilSchemaCardModel;
  confirmLabel?: string;
}

export interface ConnectorSetupCardProps extends SchemaCardSharedProps {
  model: PhilSchemaCardModel;
  onConnect?: (connectorKey: string, model: PhilSchemaCardModel) => void | Promise<void>;
}

export interface PhilSchemaCardRendererProps extends SchemaCardSharedProps {
  card: PhilCard;
  onConnect?: (connectorKey: string, model: PhilSchemaCardModel) => void | Promise<void>;
}

export function StagedProposalCard({
  model,
  error,
  allowConfirm = true,
  confirmLabel = 'Confirm proposal',
  onFieldChange,
  onConfirm,
  onNavigate,
  onActivateCitation,
  'data-testid': testId = 'schema-card-staged-proposal',
}: StagedProposalCardProps) {
  const { values, updateField } = useEditableSchemaValues(model, onFieldChange);
  const isEmpty = model.fields.length === 0 && !model.summary;

  return (
    <SchemaCardFrame
      model={model}
      testId={testId}
      error={error}
      emptyMessage={isEmpty ? 'No staged fields to review.' : null}
      confirmLabel={onConfirm ? confirmLabel : null}
      submittedLabel="Proposal submitted for approval"
      allowConfirm={allowConfirm}
      onConfirm={onConfirm ? () => onConfirm(values, model) : undefined}
      onNavigate={onNavigate}
      onActivateCitation={onActivateCitation}
    >
      {model.fields.map((field) => (
        <SchemaEditableField
          key={field.key}
          cardId={model.id}
          field={field}
          value={values[field.key] ?? ''}
          disabled={!allowConfirm}
          onChange={updateField}
        />
      ))}
    </SchemaCardFrame>
  );
}

export function ConnectorSetupCard({
  model,
  error,
  allowConfirm = true,
  onConnect,
  onConfirm,
  onNavigate,
  onActivateCitation,
  'data-testid': testId = 'schema-card-connector-setup',
}: ConnectorSetupCardProps) {
  const connectorKey = model.connector?.connectorKey ?? '';
  const connectorLabel = model.connector?.connectorLabel ?? '';
  const scopes = model.connector?.scopes ?? [];
  const isEmpty = !connectorKey && !connectorLabel && !model.summary;
  const triggerConnect =
    onConnect || onConfirm
      ? () => {
          if (onConnect) return onConnect(connectorKey, model);
          if (onConfirm) return onConfirm({ connectorKey }, model);
          return undefined;
        }
      : undefined;

  return (
    <SchemaCardFrame
      model={model}
      testId={testId}
      error={error}
      emptyMessage={isEmpty ? 'No integration selected for setup.' : null}
      confirmLabel={triggerConnect ? `Connect ${connectorLabel || 'integration'}` : null}
      submittedLabel="Connector handoff started"
      allowConfirm={allowConfirm}
      onConfirm={triggerConnect}
      onNavigate={onNavigate}
      onActivateCitation={onActivateCitation}
    >
      {scopes.length > 0 ? (
        <div
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' }}
          data-testid="schema-card-connector-scopes"
        >
          {scopes.map((scope) => (
            <span
              key={scope}
              style={{
                fontSize: '0.73rem',
                fontWeight: 600,
                padding: '0.2rem 0.55rem',
                borderRadius: 999,
                border: '1px solid var(--ml-color-border-strong)',
                color: 'var(--ml-color-text-primary)',
              }}
            >
              {scope}
            </span>
          ))}
        </div>
      ) : null}
      <div style={{ fontSize: '0.76rem', color: 'var(--ml-color-text-muted)', lineHeight: 1.45 }}>
        Sign-in happens directly with {connectorLabel || 'the provider'}. Mindlight never stores
        your raw login credentials.
      </div>
    </SchemaCardFrame>
  );
}

export function PhilSchemaCardRenderer({
  card,
  error,
  allowConfirm = true,
  onFieldChange,
  onConfirm,
  onConnect,
  onNavigate,
  onActivateCitation,
  'data-testid': testId,
}: PhilSchemaCardRendererProps) {
  const model = React.useMemo(() => toPhilSchemaCardModel(card), [card]);
  const shared = {
    error,
    allowConfirm,
    onFieldChange,
    onConfirm,
    onNavigate,
    onActivateCitation,
    ...(testId ? { 'data-testid': testId } : {}),
  };
  switch (model.archetype) {
    case 'data_table':
      return <DataTableCard model={model} {...shared} />;
    case 'document_diff':
      return <DocumentDiffCard model={model} {...shared} />;
    case 'connector_setup':
      return <ConnectorSetupCard model={model} onConnect={onConnect} {...shared} />;
    case 'staged_proposal':
    default:
      return <StagedProposalCard model={model} {...shared} />;
  }
}

export function PhilMountedSchemaCard({
  card,
  allowApply,
  onApplyActions,
  onNavigate,
  'data-testid': testId,
}: {
  card: PhilCard;
  allowApply: boolean;
  onApplyActions?: (actions: TaskActionV1[], card: PhilCard) => void | Promise<void>;
  onNavigate?: (action: TaskActionV1, card: PhilCard) => void | Promise<void>;
  'data-testid'?: string;
}) {
  if (!isSchemaArchetypeCard(card)) return null;
  const schemaProps = createSchemaCardRendererProps({
    card,
    allowApply,
    onApplyActions,
    onNavigate,
  });
  return <PhilSchemaCardRenderer card={card} data-testid={testId} {...schemaProps} />;
}
