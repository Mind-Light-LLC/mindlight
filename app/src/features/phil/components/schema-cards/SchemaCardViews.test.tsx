import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';
import { DataTableCard, DocumentDiffCard, useEditableSchemaValues } from './SchemaCardViews';
import { toPhilSchemaCardModel, type PhilSchemaCardModel } from './schemaCardTypes';

function makeNavAction(target: string, label: string): TaskActionV1 {
  return {
    taskActionVersion: 1,
    stepIndex: 0,
    intent: label,
    actionKind: 'navigate',
    target,
    args: { label },
    risk: 'read_only',
  };
}

describe('useEditableSchemaValues', () => {
  it('initializes field values, notifies onFieldChange, and resets when model changes', () => {
    const onFieldChange = vi.fn();
    const initialModel = toPhilSchemaCardModel({
      id: 'hook-1',
      kind: 'draft',
      title: 'Initial Draft',
      fields: [{ key: 'reviewer', label: 'Reviewer', type: 'text', value: 'Maya' }],
      data: { schemaArchetype: 'document_diff', afterText: 'First draft body' },
    });

    const { result, rerender } = renderHook(
      ({ model }) => useEditableSchemaValues(model, onFieldChange),
      { initialProps: { model: initialModel } },
    );

    expect(result.current.values).toEqual({
      reviewer: 'Maya',
      afterText: 'First draft body',
    });

    act(() => {
      result.current.updateField('afterText', 'Edited draft body');
    });
    expect(result.current.values.afterText).toBe('Edited draft body');
    expect(onFieldChange).toHaveBeenCalledWith('afterText', 'Edited draft body', initialModel);

    const nextModel = toPhilSchemaCardModel({
      id: 'hook-2',
      kind: 'draft',
      title: 'Replacement Draft',
      fields: [{ key: 'reviewer', label: 'Reviewer', type: 'text', value: 'Devon' }],
      data: { schemaArchetype: 'document_diff', afterText: 'Second draft body' },
    });
    rerender({ model: nextModel });

    expect(result.current.values).toEqual({
      reviewer: 'Devon',
      afterText: 'Second draft body',
    });
  });
});

describe('DataTableCard', () => {
  it('renders column headers, rows, navigation, citations, and Confirm selection callback', () => {
    const onConfirm = vi.fn();
    const onNavigate = vi.fn();
    const onActivateCitation = vi.fn();
    const navAction = makeNavAction('verification', 'Open Verification');
    const card: PhilCard = {
      id: 'tbl-1',
      kind: 'summary',
      title: 'Pending Income Checks',
      actions: [navAction],
      citations: [{ kind: 'aggregate', read: 'list_income_checks', sourceClass: 'official' }],
      data: {
        schemaArchetype: 'data_table',
        room: 'verification',
        columns: ['Case', 'Band', 'Good Through'],
        rows: [
          ['C-104', '50% AMI', '2027-03-01'],
          ['C-209', '30% AMI', '2027-04-15'],
        ],
      },
    };
    const model = toPhilSchemaCardModel(card);

    render(
      <DataTableCard
        model={model}
        data-testid="custom-table-card"
        onConfirm={onConfirm}
        onNavigate={onNavigate}
        onActivateCitation={onActivateCitation}
      />,
    );

    expect(screen.getByTestId('custom-table-card')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Pending Income Checks' });
    expect(table).toHaveAttribute('data-testid', 'schema-card-table');
    expect(screen.getByRole('columnheader', { name: 'Good Through' })).toBeInTheDocument();
    expect(screen.getByText('C-104')).toBeInTheDocument();
    expect(screen.getByText('30% AMI')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('phil-card-nav'));
    expect(onNavigate).toHaveBeenCalledWith(navAction, card);

    const confirmBtn = screen.getByTestId('schema-card-confirm');
    expect(confirmBtn).toHaveTextContent('Confirm selection');
    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledWith({}, model);
  });

  it('renders empty state when rows are empty and omits thead when columns are absent', () => {
    const emptyModel = toPhilSchemaCardModel({
      id: 'tbl-empty',
      kind: 'summary',
      title: 'Empty Queue',
      data: { schemaArchetype: 'data_table', room: 'auditing', columns: ['Item'], rows: [] },
    });

    const { unmount } = render(<DataTableCard model={emptyModel} />);
    expect(screen.getByTestId('schema-card-data-table')).toBeInTheDocument();
    expect(screen.getByTestId('schema-card-empty')).toHaveTextContent(
      'No matching records in this table.',
    );
    expect(screen.queryByTestId('schema-card-confirm')).not.toBeInTheDocument();
    unmount();

    const headlessModel: PhilSchemaCardModel = {
      ...toPhilSchemaCardModel({
        id: 'tbl-headless',
        kind: 'summary',
        title: 'Headerless Rows',
        data: { schemaArchetype: 'data_table', rows: [['Row A', 'Ready']] },
      }),
    };
    render(<DataTableCard model={headlessModel} allowConfirm={false} onConfirm={vi.fn()} />);
    const table = screen.getByTestId('schema-card-table');
    expect(table.querySelector('thead')).toBeNull();
    expect(screen.getByText('Row A')).toBeInTheDocument();
    expect(screen.getByTestId('schema-card-confirm')).toBeDisabled();
  });
});

describe('DocumentDiffCard', () => {
  it('renders current and proposed text, updates proposed text, and submits edited revision', () => {
    const onFieldChange = vi.fn();
    const onConfirm = vi.fn();
    const model = toPhilSchemaCardModel({
      id: 'diff-1',
      kind: 'draft',
      title: 'Narrative Statement Revision',
      data: {
        schemaArchetype: 'document_diff',
        room: 'grants',
        sectionLabel: 'Statement of need',
        beforeText: 'Serves 120 households per year.',
        afterText: 'Serves 165 Alameda County households per year.',
      },
    });

    render(
      <DocumentDiffCard
        model={model}
        confirmLabel="Approve narrative"
        data-testid="custom-diff-card"
        onFieldChange={onFieldChange}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByTestId('custom-diff-card')).toBeInTheDocument();
    expect(screen.getByText('Current text')).toBeInTheDocument();
    expect(screen.getByTestId('schema-card-diff-before')).toHaveTextContent(
      'Serves 120 households per year.',
    );

    const textarea = screen.getByLabelText('Statement of need');
    expect(textarea).toHaveAttribute('data-testid', 'schema-card-diff-after');
    expect(textarea).toHaveValue('Serves 165 Alameda County households per year.');

    fireEvent.change(textarea, {
      target: { value: 'Serves 180 Alameda County households with housing navigation.' },
    });
    expect(onFieldChange).toHaveBeenCalledWith(
      'afterText',
      'Serves 180 Alameda County households with housing navigation.',
      model,
    );

    const confirmBtn = screen.getByTestId('schema-card-confirm');
    expect(confirmBtn).toHaveTextContent('Approve narrative');
    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledWith(
      { afterText: 'Serves 180 Alameda County households with housing navigation.' },
      model,
    );
  });

  it('handles proposed-only diffs, read-only locking, and empty diff states', () => {
    const proposedOnlyModel = toPhilSchemaCardModel({
      id: 'diff-new',
      kind: 'draft',
      title: 'New Clause',
      data: {
        schemaArchetype: 'document_diff',
        room: 'cases',
        afterText: 'Initial case intake completed.',
      },
    });

    const { unmount } = render(
      <DocumentDiffCard model={proposedOnlyModel} allowConfirm={false} onConfirm={vi.fn()} />,
    );
    expect(screen.getByTestId('schema-card-document-diff')).toBeInTheDocument();
    expect(screen.queryByTestId('schema-card-diff-before')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Proposed text')).toBeDisabled();
    expect(screen.getByTestId('schema-card-confirm')).toBeDisabled();
    unmount();

    const emptyDiffModel: PhilSchemaCardModel = {
      ...toPhilSchemaCardModel({
        id: 'diff-empty',
        kind: 'draft',
        title: 'Blank Revision',
        data: { schemaArchetype: 'document_diff' },
      }),
      diff: null,
    };
    render(<DocumentDiffCard model={emptyDiffModel} />);
    expect(screen.getByTestId('schema-card-empty')).toHaveTextContent(
      'No document changes staged for review.',
    );
    expect(screen.queryByTestId('schema-card-confirm')).not.toBeInTheDocument();
  });
});
