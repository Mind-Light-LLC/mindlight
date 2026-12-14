import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';
import { SchemaCardFrame, type SchemaCardFrameProps } from './SchemaCardFrame';
import {
  SchemaEditableField,
  schemaInputStyle,
  type SchemaEditableFieldProps,
} from './SchemaEditableField';
import { useEditableSchemaValues } from './SchemaCardViews';
import {
  ConnectorSetupCard,
  DataTableCard,
  DocumentDiffCard,
  PhilSchemaCardRenderer,
  StagedProposalCard,
  type ConnectorSetupCardProps,
  type DataTableCardProps,
  type DocumentDiffCardProps,
  type PhilSchemaCardRendererProps,
  type SchemaCardSharedProps,
  type StagedProposalCardProps,
} from './PhilSchemaCardRenderer';
import {
  archetypeDisplayLabel,
  buildInitialFieldValues,
  inferSchemaCardArchetype,
  inferSchemaCardRoom,
  isSchemaCardArchetype,
  isSchemaCardRoom,
  roomDisplayLabel,
  SCHEMA_CARD_ARCHETYPES,
  SCHEMA_CARD_ROOMS,
  toPhilSchemaCardModel,
  type PhilSchemaCardModel,
  type SchemaCardArchetype,
  type SchemaCardConnectorData,
  type SchemaCardDiffData,
  type SchemaCardFieldMap,
  type SchemaCardFieldValue,
  type SchemaCardRoom,
  type SchemaCardTableData,
} from './schemaCardTypes';

function makeNavAction(target: string, label: string, room?: SchemaCardRoom): TaskActionV1 {
  return {
    taskActionVersion: 1,
    stepIndex: 0,
    intent: label,
    actionKind: 'navigate',
    target,
    args: room ? { label, room } : { label },
    risk: 'read_only',
  };
}

describe('schemaCardTypes inference and normalization', () => {
  it('validates archetypes, rooms, display labels, and initial field values', () => {
    expect(SCHEMA_CARD_ARCHETYPES).toEqual([
      'staged_proposal',
      'data_table',
      'document_diff',
      'connector_setup',
    ]);
    expect(SCHEMA_CARD_ROOMS).toContain('cases');
    expect(SCHEMA_CARD_ROOMS).toContain('verification');
    expect(SCHEMA_CARD_ROOMS).toContain('auditing');
    expect(isSchemaCardArchetype('data_table')).toBe(true);
    expect(isSchemaCardArchetype('unknown')).toBe(false);
    expect(isSchemaCardRoom('cases')).toBe(true);
    expect(isSchemaCardRoom('mars')).toBe(false);

    const arch: SchemaCardArchetype = 'staged_proposal';
    const room: SchemaCardRoom = 'auditing';
    expect(archetypeDisplayLabel(arch)).toBe('Staged Proposal');
    expect(roomDisplayLabel(room)).toBe('Auditing');
    expect(schemaInputStyle.width).toBe('100%');
    expect(typeof useEditableSchemaValues).toBe('function');

    const card: PhilCard = {
      id: 'infer-1',
      kind: 'draft',
      title: 'Grant Section Update',
      actions: [makeNavAction('programs:enrolled', 'Open Cases', 'cases')],
      data: { beforeText: 'Old', afterText: 'New', sectionLabel: 'Need' },
    };
    expect(inferSchemaCardArchetype(card)).toBe('document_diff');
    expect(inferSchemaCardRoom(card)).toBe('cases');

    const model: PhilSchemaCardModel = toPhilSchemaCardModel(card);
    const diff: SchemaCardDiffData | null = model.diff;
    const tbl: SchemaCardTableData | null = model.table;
    const conn: SchemaCardConnectorData | null = model.connector;
    expect(diff?.afterText).toBe('New');
    expect(tbl).toBeNull();
    expect(conn).toBeNull();

    const init: SchemaCardFieldMap = buildInitialFieldValues(model);
    const val: SchemaCardFieldValue = init.afterText;
    expect(val).toBe('New');
  });
});

describe('PhilSchemaCardRenderer across Grants, Financials, Cases, Verification, and Auditing', () => {
  it('renders StagedProposalCard for Financials with editable fields, citations, and Confirm/Open callbacks', () => {
    const onFieldChange = vi.fn();
    const onConfirm = vi.fn();
    const onNavigate = vi.fn();
    const onActivateCitation = vi.fn();

    const card: PhilCard = {
      id: 'fin-prop-1',
      kind: 'form',
      title: 'Stage Rental Assistance Payment',
      summary: 'Backed by approved Tier 1 verification.',
      fields: [
        { key: 'payee', label: 'Payee', type: 'text', value: 'Harbor Mgmt', required: true },
        { key: 'amount', label: 'Amount', type: 'number', value: 1850, required: true },
        { key: 'urgent', label: 'Expedited', type: 'checkbox', value: false },
      ],
      actions: [makeNavAction('financials', 'Open Finance')],
      citations: [{ kind: 'fund', fundId: 'fund-1', sourceClass: 'verified_internal' }],
      data: {
        schemaArchetype: 'staged_proposal',
        room: 'financials',
        approvalHint: 'Requires second Finance approver',
      },
    };

    const props: PhilSchemaCardRendererProps = {
      card,
      onFieldChange,
      onConfirm,
      onNavigate,
      onActivateCitation,
    };
    render(<PhilSchemaCardRenderer {...props} />);

    const region = screen.getByRole('region', {
      name: 'Financials Staged Proposal: Stage Rental Assistance Payment',
    });
    expect(region).toHaveAttribute('data-schema-archetype', 'staged_proposal');
    expect(region).toHaveAttribute('data-schema-room', 'financials');
    expect(screen.getByTestId('schema-card-approval-hint')).toHaveTextContent(
      'Requires second Finance approver',
    );

    fireEvent.change(screen.getByTestId('schema-card-field-amount'), { target: { value: '2100' } });
    fireEvent.click(screen.getByTestId('schema-card-field-urgent'));
    expect(onFieldChange).toHaveBeenCalledWith(
      'amount',
      2100,
      expect.objectContaining({ id: 'fin-prop-1' }),
    );
    expect(onFieldChange).toHaveBeenCalledWith(
      'urgent',
      true,
      expect.objectContaining({ id: 'fin-prop-1' }),
    );

    fireEvent.click(screen.getByTestId('phil-citation-pill').querySelector('button')!);
    expect(onActivateCitation).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('phil-card-nav'));
    expect(onNavigate).toHaveBeenCalledWith(card.actions![0], card);

    fireEvent.click(screen.getByTestId('schema-card-confirm'));
    expect(onConfirm).toHaveBeenCalledWith(
      { payee: 'Harbor Mgmt', amount: 2100, urgent: true },
      expect.objectContaining({ id: 'fin-prop-1', room: 'financials' }),
    );
  });

  it('renders DataTableCard for Verification and Auditing with accessible table semantics', () => {
    const verificationCard: PhilCard = {
      id: 'ver-tbl-1',
      kind: 'summary',
      title: 'Verification Queue',
      actions: [makeNavAction('verification', 'Open Verification')],
      citations: [
        { kind: 'aggregate', read: 'get_verification_queue', sourceClass: 'verified_internal' },
      ],
      data: {
        schemaArchetype: 'data_table',
        room: 'verification',
        columns: ['Household', 'Income Band', 'Tier'],
        rows: [
          ['Maria G.', '50% AMI', 'Tier 1'],
          ['Devon R.', '30% AMI', 'Tier 2'],
        ],
      },
    };
    const { unmount } = render(<PhilSchemaCardRenderer card={verificationCard} />);
    expect(
      screen.getByRole('region', { name: 'Verification Data Table: Verification Queue' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Verification Queue' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Income Band' })).toBeInTheDocument();
    expect(screen.getByText('50% AMI')).toBeInTheDocument();
    unmount();

    const auditModel = toPhilSchemaCardModel({
      id: 'aud-tbl-1',
      kind: 'summary',
      title: 'Drawdown Readiness',
      actions: [makeNavAction('grants:audit', 'Open Auditing', 'auditing')],
      data: {
        schemaArchetype: 'data_table',
        room: 'auditing',
        columns: ['Chain Link', 'Status'],
        rows: [['Approved proof', '18 of 18']],
      },
    });
    const tableProps: DataTableCardProps = { model: auditModel, onConfirm: vi.fn() };
    render(<DataTableCard {...tableProps} />);
    expect(
      screen.getByRole('region', { name: 'Auditing Data Table: Drawdown Readiness' }),
    ).toBeInTheDocument();
    expect(screen.getByText('18 of 18')).toBeInTheDocument();
  });

  it('renders DocumentDiffCard for Cases and Grants with editable proposed text', () => {
    const onConfirm = vi.fn();
    const casesDiffModel = toPhilSchemaCardModel({
      id: 'case-diff-1',
      kind: 'draft',
      title: 'Progress Note Addendum',
      actions: [makeNavAction('programs:enrolled', 'Open Cases', 'cases')],
      citations: [{ kind: 'program', programId: 'prog-housing' }],
      data: {
        schemaArchetype: 'document_diff',
        room: 'cases',
        sectionLabel: 'Signed note addendum',
        beforeText: 'Household scheduled intake call.',
        afterText: 'Household completed intake call and requested rental assistance.',
      },
    });
    const diffProps: DocumentDiffCardProps = { model: casesDiffModel, onConfirm };
    render(<DocumentDiffCard {...diffProps} />);

    expect(
      screen.getByRole('region', { name: 'Cases Document Diff: Progress Note Addendum' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('schema-card-diff-before')).toHaveTextContent(
      'Household scheduled intake call.',
    );

    const textarea = screen.getByTestId('schema-card-diff-after');
    fireEvent.change(textarea, {
      target: { value: 'Household completed intake call and verified 50% AMI band.' },
    });
    fireEvent.click(screen.getByTestId('schema-card-confirm'));
    expect(onConfirm).toHaveBeenCalledWith(
      { afterText: 'Household completed intake call and verified 50% AMI band.' },
      casesDiffModel,
    );
  });

  it('renders ConnectorSetupCard for Grants/Settings integration handoff without storing credentials', () => {
    const onConnect = vi.fn();
    const setupModel = toPhilSchemaCardModel({
      id: 'conn-1',
      kind: 'cta',
      title: 'Connect Submittable',
      actions: [makeNavAction('settings:integrations', 'Open Settings, Integrations')],
      data: {
        schemaArchetype: 'connector_setup',
        room: 'grants',
        connectorKey: 'submittable',
        connectorLabel: 'Submittable',
        scopes: ['Applications', 'Award Decisions'],
      },
    });
    const connProps: ConnectorSetupCardProps = { model: setupModel, onConnect };
    render(<ConnectorSetupCard {...connProps} />);

    expect(
      screen.getByRole('region', { name: 'Grants Connector Setup: Connect Submittable' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('schema-card-connector-scopes')).toHaveTextContent('Applications');
    expect(screen.getByText(/never stores your raw login credentials/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('schema-card-confirm'));
    expect(onConnect).toHaveBeenCalledWith('submittable', setupModel);
  });

  it('renders empty and error states cleanly and disables Confirm when read-only or errored', () => {
    const emptyModel = toPhilSchemaCardModel({
      id: 'empty-1',
      kind: 'form',
      title: 'Empty Proposal',
      data: { schemaArchetype: 'staged_proposal', room: 'grants' },
    });
    const sharedCheck: SchemaCardSharedProps = { allowConfirm: false };
    const stagedProps: StagedProposalCardProps = {
      model: emptyModel,
      onConfirm: vi.fn(),
      ...sharedCheck,
    };
    const { rerender } = render(<StagedProposalCard {...stagedProps} />);
    expect(screen.getByTestId('schema-card-empty')).toHaveTextContent(
      'No staged fields to review.',
    );
    expect(screen.getByTestId('schema-card-confirm')).toBeDisabled();

    rerender(
      <StagedProposalCard
        model={emptyModel}
        error="Citation verification failed."
        onConfirm={vi.fn()}
        allowConfirm
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Citation verification failed.');
    expect(screen.getByTestId('schema-card-confirm')).toBeDisabled();

    const frameProps: SchemaCardFrameProps = {
      model: emptyModel,
      testId: 'direct-frame',
      emptyMessage: 'Empty frame check',
    };
    const fieldProps: SchemaEditableFieldProps = {
      cardId: 'f-card',
      field: { key: 'program', label: 'Program', type: 'select', options: ['Housing', 'Youth'] },
      value: 'Housing',
      onChange: vi.fn(),
    };
    render(
      <>
        <SchemaCardFrame {...frameProps} />
        <SchemaEditableField {...fieldProps} />
      </>,
    );
    expect(screen.getByTestId('direct-frame')).toBeInTheDocument();
    expect(screen.getByTestId('schema-card-field-program')).toBeInTheDocument();
  });

  it('renders domain-accented badges and confirm buttons across grants, financials, donors, and programs', () => {
    const rooms: SchemaCardRoom[] = ['grants', 'financials', 'donors', 'programs'];
    const badgeBackgrounds = new Set<string>();
    const confirmBackgrounds = new Set<string>();

    for (const room of rooms) {
      const { unmount } = render(
        <PhilSchemaCardRenderer
          card={{
            id: `domain-${room}`,
            kind: 'form',
            title: `${room} staged action`,
            fields: [{ key: 'note', label: 'Note', type: 'text', value: 'Ready' }],
            data: { schemaArchetype: 'staged_proposal', room, approvalHint: 'Review required' },
          }}
          onConfirm={vi.fn()}
        />,
      );
      badgeBackgrounds.add(screen.getByTestId('schema-card-badge').style.background);
      confirmBackgrounds.add(screen.getByTestId('schema-card-confirm').style.background);
      unmount();
    }

    expect(badgeBackgrounds.size).toBe(4);
    expect(confirmBackgrounds.size).toBe(4);
  });
});
