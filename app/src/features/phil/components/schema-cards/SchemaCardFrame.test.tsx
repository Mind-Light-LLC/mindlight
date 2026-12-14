import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { semantic, tint, workspaceAccent } from '@styles/palette';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';
import { SchemaCardFrame } from './SchemaCardFrame';
import { roomAccentPalette, toPhilSchemaCardModel, type SchemaCardRoom } from './schemaCardTypes';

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

describe('SchemaCardFrame', () => {
  it('renders room-prefixed region labels, summary, approval hint, and child content', () => {
    const card: PhilCard = {
      id: 'frame-room-1',
      kind: 'form',
      title: 'Approve Utility Stipend',
      summary: 'Household passed Tier 1 income check.',
      data: {
        schemaArchetype: 'staged_proposal',
        room: 'verification',
        approvalHint: 'Named verification lead required',
      },
    };
    const model = toPhilSchemaCardModel(card);

    render(
      <SchemaCardFrame model={model} testId="frame-with-room">
        <div data-testid="frame-body-content">Body payload</div>
      </SchemaCardFrame>,
    );

    const region = screen.getByRole('region', {
      name: 'Verification Staged Proposal: Approve Utility Stipend',
    });
    expect(region).toHaveAttribute('data-testid', 'frame-with-room');
    expect(region).toHaveAttribute('data-schema-archetype', 'staged_proposal');
    expect(region).toHaveAttribute('data-schema-room', 'verification');
    expect(screen.getByTestId('schema-card-badge')).toHaveTextContent(
      'Verification · Staged Proposal',
    );
    expect(screen.getByText('Household passed Tier 1 income check.')).toBeInTheDocument();
    expect(screen.getByTestId('schema-card-approval-hint')).toHaveTextContent(
      'Named verification lead required',
    );
    expect(screen.getByTestId('frame-body-content')).toHaveTextContent('Body payload');
    expect(screen.queryByTestId('schema-card-citations')).not.toBeInTheDocument();
    expect(screen.queryByTestId('schema-card-confirm')).not.toBeInTheDocument();
  });

  it('omits room metadata, summary, approval hint, and footer when absent from the model', () => {
    const card: PhilCard = {
      id: 'frame-plain-1',
      kind: 'summary',
      title: 'Unscoped Table Preview',
      data: { schemaArchetype: 'data_table' },
    };
    const model = toPhilSchemaCardModel(card);

    render(
      <SchemaCardFrame model={model} testId="frame-no-room">
        <span>Plain body</span>
      </SchemaCardFrame>,
    );

    const region = screen.getByRole('region', { name: 'Data Table: Unscoped Table Preview' });
    expect(region).not.toHaveAttribute('data-schema-room');
    expect(screen.getByTestId('schema-card-badge')).toHaveTextContent('Data Table');
    expect(screen.queryByTestId('schema-card-approval-hint')).not.toBeInTheDocument();
    expect(region.querySelector('footer')).toBeNull();
  });

  it('prioritizes error alerts over empty messages and children, and empty messages over children', () => {
    const model = toPhilSchemaCardModel({
      id: 'frame-state-1',
      kind: 'form',
      title: 'State Precedence Card',
      data: { schemaArchetype: 'staged_proposal', room: 'grants' },
    });

    const { rerender } = render(
      <SchemaCardFrame
        model={model}
        testId="frame-states"
        error="Policy check rejected this draft."
        emptyMessage="Nothing staged."
      >
        <div data-testid="frame-child">Hidden child</div>
      </SchemaCardFrame>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Policy check rejected this draft.');
    expect(screen.queryByTestId('schema-card-empty')).not.toBeInTheDocument();
    expect(screen.queryByTestId('frame-child')).not.toBeInTheDocument();

    rerender(
      <SchemaCardFrame model={model} testId="frame-states" emptyMessage="Nothing staged.">
        <div data-testid="frame-child">Hidden child</div>
      </SchemaCardFrame>,
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByTestId('schema-card-empty')).toHaveTextContent('Nothing staged.');
    expect(screen.queryByTestId('frame-child')).not.toBeInTheDocument();
  });

  it('renders provenance citations and forwards citation activation callbacks', () => {
    const onActivateCitation = vi.fn();
    const model = toPhilSchemaCardModel({
      id: 'frame-cit-1',
      kind: 'summary',
      title: 'Cited Summary',
      citations: [
        { kind: 'fund', fundId: 'fund-housing', sourceClass: 'verified_internal' },
        { kind: 'program', programId: 'prog-shelter' },
      ],
      data: { schemaArchetype: 'data_table', room: 'financials' },
    });

    render(
      <SchemaCardFrame
        model={model}
        testId="frame-citations"
        onActivateCitation={onActivateCitation}
      >
        <span>Cited content</span>
      </SchemaCardFrame>,
    );

    const row = screen.getByTestId('schema-card-citations');
    expect(row).toBeInTheDocument();
    const pills = screen.getAllByTestId('phil-citation-pill');
    expect(pills).toHaveLength(2);

    const firstButton = pills[0]?.querySelector('button');
    const secondButton = pills[1]?.querySelector('button');
    expect(firstButton).not.toBeNull();
    expect(secondButton).not.toBeNull();
    fireEvent.click(firstButton!);
    fireEvent.click(secondButton!);
    expect(onActivateCitation).toHaveBeenNthCalledWith(1, 'citation:0');
    expect(onActivateCitation).toHaveBeenNthCalledWith(2, 'program:prog-shelter');
  });

  it('wires navigation doors and confirm controls across enabled, read-only, missing-handler, and error states', () => {
    const onNavigate = vi.fn();
    const onConfirm = vi.fn();
    const navAction = makeNavAction('grants', 'Open Grants');
    const card: PhilCard = {
      id: 'frame-footer-1',
      kind: 'form',
      title: 'Submit LOI Package',
      actions: [navAction],
      data: { schemaArchetype: 'staged_proposal', room: 'grants' },
    };
    const model = toPhilSchemaCardModel(card);

    const { rerender } = render(
      <SchemaCardFrame
        model={model}
        testId="frame-footer"
        confirmLabel="Confirm LOI"
        onConfirm={onConfirm}
        onNavigate={onNavigate}
      >
        <span>Ready</span>
      </SchemaCardFrame>,
    );

    const navBtn = screen.getByTestId('phil-card-nav');
    expect(navBtn).toBeEnabled();
    fireEvent.click(navBtn);
    expect(onNavigate).toHaveBeenCalledWith(navAction, card);

    const confirmBtn = screen.getByTestId('schema-card-confirm');
    expect(confirmBtn).toBeEnabled();
    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    // Without onNavigate or onConfirm handlers, both controls render disabled.
    rerender(
      <SchemaCardFrame model={model} testId="frame-footer" confirmLabel="Confirm LOI">
        <span>Read-only host</span>
      </SchemaCardFrame>,
    );
    expect(screen.getByTestId('phil-card-nav')).toBeDisabled();
    expect(screen.getByTestId('schema-card-confirm')).toBeDisabled();

    // Explicit allowConfirm=false disables confirmation even with onConfirm present.
    rerender(
      <SchemaCardFrame
        model={model}
        testId="frame-footer"
        confirmLabel="Confirm LOI"
        allowConfirm={false}
        onConfirm={onConfirm}
      >
        <span>Locked</span>
      </SchemaCardFrame>,
    );
    expect(screen.getByTestId('schema-card-confirm')).toBeDisabled();

    // Active error disables confirmation even when allowConfirm is true.
    rerender(
      <SchemaCardFrame
        model={model}
        testId="frame-footer"
        confirmLabel="Confirm LOI"
        allowConfirm
        error="Missing required signature."
        onConfirm={onConfirm}
      >
        <span>Errored</span>
      </SchemaCardFrame>,
    );
    expect(screen.getByTestId('schema-card-confirm')).toBeDisabled();
  });

  it('applies distinct domain workspaceAccent styles for grants, financials, donors, programs, verification, and phil fallback', () => {
    const cases: Array<{ room: SchemaCardRoom | null; expectedHex: string }> = [
      { room: 'grants', expectedHex: workspaceAccent.grants },
      { room: 'financials', expectedHex: workspaceAccent.financials },
      { room: 'donors', expectedHex: workspaceAccent.donors },
      { room: 'programs', expectedHex: semantic.info },
      { room: 'verification', expectedHex: workspaceAccent.verification },
      { room: null, expectedHex: workspaceAccent.phil },
    ];

    const seenHints = new Set<string>();
    for (const { room, expectedHex } of cases) {
      const palette = roomAccentPalette(room);
      expect(palette.accent).toBe(expectedHex);
      expect(palette.soft).toBe(tint(expectedHex, 0.12));
      expect(palette.border).toBe(tint(expectedHex, 0.28));

      const model = toPhilSchemaCardModel({
        id: `accent-${room ?? 'phil'}`,
        kind: 'form',
        title: `Card ${room ?? 'phil'}`,
        data: {
          schemaArchetype: 'staged_proposal',
          ...(room ? { room } : {}),
          approvalHint: 'Human approval required',
        },
      });
      const testId = `frame-accent-${room ?? 'phil'}`;
      const { unmount } = render(
        <SchemaCardFrame model={model} testId={testId} confirmLabel="Confirm" onConfirm={vi.fn()}>
          <span>Body</span>
        </SchemaCardFrame>,
      );

      const hint = screen.getByTestId('schema-card-approval-hint');
      const confirmBtn = screen.getByTestId('schema-card-confirm');
      expect(hint.style.background).toBe(palette.soft);
      expect(confirmBtn.style.background).toBe(palette.soft);
      seenHints.add(hint.style.background);
      unmount();
    }

    // All 6 rooms/fallbacks must yield distinct accent backgrounds.
    expect(seenHints.size).toBe(6);
  });
});
