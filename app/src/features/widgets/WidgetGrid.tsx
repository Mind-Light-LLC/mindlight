import { useState } from 'react';
import { Modal } from '@components/ui/Modal';
import { SurfaceState } from '@components/ui/SurfaceState';
import { typography } from '@styles/tokens';
import { MUTED_INK } from './widgetCardStyles';
import { allowanceLine } from './widgetCopy';
import { WidgetCard } from './WidgetCard';
import type { WidgetAllowance, WidgetView } from './widgetTypes';

export type WidgetGridState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; widgets: WidgetView[] };

export interface WidgetGridProps {
  /** The workspace's name in the reader's words: "Finances", "Donors", "Programs". */
  workspaceLabel: string;
  accent: string;
  nonprofitId: string;
  state: WidgetGridState;
  /** Null while the allowance read is loading or failed; the line is then left out. */
  allowance: WidgetAllowance | null;
  onRunNow?: (installId: string) => void;
  pendingRunIds?: ReadonlySet<string>;
  onAddWidget?: () => void;
  onRemove?: (installId: string) => void;
  removingIds?: ReadonlySet<string>;
  now?: Date;
}

const captionStyle = {
  margin: 0,
  fontSize: typography.xs,
  fontWeight: typography.bold,
  letterSpacing: '0.12em',
  textTransform: 'uppercase' as const,
  color: MUTED_INK,
};

/**
 * "Your widgets": the grid below a workspace's headline and tab body (spec.md, "The
 * tab body", item 3). Columns fill the width at a readable card size, so the grid is
 * one column on a phone and two or three on a desk without a breakpoint of its own.
 *
 * Every state is honest (DR-006): loading is a skeleton, a failed read is an error
 * with retry, and an empty grid says it is empty. Nothing is ever filled in.
 */
export function WidgetGrid({
  workspaceLabel,
  accent,
  nonprofitId,
  state,
  allowance,
  onRunNow,
  pendingRunIds,
  onAddWidget,
  onRemove,
  removingIds,
  now,
}: WidgetGridProps) {
  const [removing, setRemoving] = useState<WidgetView | null>(null);
  const headingId = `widgets-${workspaceLabel.toLowerCase()}-heading`;
  const allowanceText = allowanceLine(allowance);

  return (
    <section
      aria-labelledby={headingId}
      data-testid="workspace-widget-grid"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', minWidth: 0 }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.9rem' }}>
        <h2 id={headingId} style={captionStyle}>
          Your widgets
        </h2>
        {allowanceText ? (
          <p style={{ margin: 0, fontSize: typography.sm, color: MUTED_INK }}>{allowanceText}</p>
        ) : null}
        {onAddWidget && state.status === 'ready' ? (
          <button
            type="button"
            onClick={onAddWidget}
            style={{
              marginLeft: 'auto',
              minHeight: 44,
              padding: '0.45rem 0.9rem',
              border: '1px solid var(--ml-color-border-subtle)',
              borderRadius: 999,
              background: 'var(--ml-color-bg-elevated)',
              color: 'var(--ml-color-text-primary)',
              fontFamily: 'inherit',
              fontSize: typography.sm,
              fontWeight: typography.bold,
              cursor: 'pointer',
            }}
          >
            Add widget
          </button>
        ) : null}
      </div>

      {state.status === 'loading' ? (
        <SurfaceState state="loading" shape="rows" lines={2} label="Loading your widgets" />
      ) : state.status === 'error' ? (
        <SurfaceState
          state="error"
          title="Could not load your widgets"
          message={`The widgets on ${workspaceLabel} did not load. Nothing was changed.`}
          retry={state.retry}
        />
      ) : state.widgets.length === 0 ? (
        <SurfaceState
          state="empty"
          accent={accent}
          title={`No widgets on ${workspaceLabel} yet`}
          description="Tools, tasks and kits added here show up in this grid."
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 19rem), 1fr))',
            gap: '0.9rem',
          }}
        >
          {state.widgets.map((widget) => (
            <div key={widget.installId} style={{ minWidth: 0 }}>
              <WidgetCard
                widget={widget}
                accent={accent}
                nonprofitId={nonprofitId}
                onRunNow={onRunNow}
                runPending={pendingRunIds?.has(widget.installId) ?? false}
                now={now}
              />
              {onRemove ? (
                <button
                  type="button"
                  disabled={removingIds?.has(widget.installId) ?? false}
                  onClick={() => setRemoving(widget)}
                  style={{
                    marginTop: '0.4rem',
                    padding: '0.5rem',
                    minHeight: 44,
                    border: 0,
                    background: 'transparent',
                    color: MUTED_INK,
                    fontSize: typography.sm,
                    cursor: 'pointer',
                  }}
                >
                  Remove {widget.title}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      )}
      {removing && onRemove ? (
        <Modal isOpen onClose={() => setRemoving(null)} size="sm">
          <Modal.Header title="Remove widget?" onClose={() => setRemoving(null)} />
          <Modal.Body>
            <p>Remove {removing.title} from this page? Its past runs remain in the record.</p>
          </Modal.Body>
          <Modal.Footer align="end">
            <button type="button" onClick={() => setRemoving(null)}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onRemove(removing.installId);
                setRemoving(null);
              }}
            >
              Remove widget
            </button>
          </Modal.Footer>
        </Modal>
      ) : null}
    </section>
  );
}
