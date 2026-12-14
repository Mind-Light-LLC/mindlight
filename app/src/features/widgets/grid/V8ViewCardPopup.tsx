/**
 * Pop-up workbench body for a custom Phil view card: renders the full chart,
 * lets authorized operators switch the chart mark, narrow team visibility
 * (`viewerScope`), and publish stateless chart templates (leadership + verified org).
 */
import { datasetCaptureAction } from './cardCapture';
import { V8Cap, V8Sub } from './v8Parts';
import { V8ViewCard } from './V8ViewCard';
import type { EvaluatedViewModel } from './viewEvaluator';
import type { V8ViewActionHandler } from './viewFaceModel';
import {
  VIEW_MARK_KINDS,
  type ViewDatasetKind,
  type ViewMarkKind,
  type ViewRenderDescriptor,
  type ViewerScopeKind,
  type WorkspaceViewDataSnapshot,
} from './viewNormalize';
import styles from './v8ViewCard.module.css';

export interface V8ViewCardPopupProps {
  descriptor: ViewRenderDescriptor;
  snapshot?: Partial<WorkspaceViewDataSnapshot>;
  model?: EvaluatedViewModel;
  onAction?: V8ViewActionHandler;
  viewerScope: ViewerScopeKind;
  sharedPublicly: boolean;
  canLead: boolean;
  orgVerified: boolean;
  onChangeMark?: (mark: ViewMarkKind) => void;
  onChangeViewerScope?: (scope: ViewerScopeKind) => void;
  onToggleShare?: (shared: boolean) => void;
  onAddRecord?: (dataset: ViewDatasetKind) => void;
}

const MARKS: Record<ViewMarkKind, string> = {
  gantt: 'Gantt',
  bars: 'Bars',
  rings: 'Donut',
  sankey: 'Sankey',
  funnel: 'Funnel',
  battery: 'Runway',
  area: 'Area',
  meters: 'Meters',
  table: 'Table',
};

const SCOPES: ReadonlyArray<readonly [ViewerScopeKind, string]> = [
  ['all_allowed', 'All allowed roles'],
  ['staff_and_up', 'Staff & up'],
  ['directors_and_up', 'Directors & up'],
  ['leadership_only', 'Leadership only'],
];

function PillOptions<T extends string>({
  items,
  active,
  onPick,
}: {
  items: ReadonlyArray<readonly [T, string]>;
  active: T;
  onPick?: (v: T) => void;
}) {
  return (
    <div className={styles.pillGroup}>
      {items.map(([k, label]) => (
        <button
          key={k}
          type="button"
          className={styles.pillOption}
          aria-pressed={active === k}
          onClick={() => onPick?.(k)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function V8ViewCardPopup({
  descriptor,
  snapshot,
  model,
  onAction,
  viewerScope,
  sharedPublicly,
  canLead,
  orgVerified,
  onChangeMark,
  onChangeViewerScope,
  onToggleShare,
  onAddRecord,
}: V8ViewCardPopupProps) {
  const captureAction = datasetCaptureAction(descriptor.dataset);
  const lockMsg = !canLead
    ? 'Only leadership can share cards publicly'
    : !orgVerified
      ? 'Verify your organization to share templates publicly'
      : null;

  return (
    <div className={styles.popupRoot} data-testid="v8-view-card-popup">
      <V8ViewCard
        descriptor={descriptor}
        visibility="full"
        snapshot={snapshot}
        model={model}
        onAction={onAction}
      />

      <section
        className={styles.popupSection}
        aria-label="Add details"
        data-testid="v8-view-card-capture"
      >
        <V8Cap>Add details</V8Cap>
        <div className={styles.shareRow}>
          <div>
            <strong>{captureAction.label}</strong>
            <V8Sub>
              {captureAction.respectsApprovalPolicy
                ? 'New records follow your organization approval rules.'
                : 'Updates this card and any sibling cards backed by the same records.'}
            </V8Sub>
          </div>
          {onAddRecord ? (
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => onAddRecord(descriptor.dataset)}
            >
              {captureAction.label}
            </button>
          ) : null}
        </div>
      </section>

      <section className={styles.popupSection} aria-label="Switch chart mark">
        <V8Cap>Chart mark</V8Cap>
        <PillOptions
          items={VIEW_MARK_KINDS.map((m) => [m, MARKS[m]] as const)}
          active={descriptor.mark}
          onPick={onChangeMark}
        />
      </section>

      <section className={styles.popupSection} aria-label="Team view">
        <V8Cap>Team view</V8Cap>
        <V8Sub>
          Narrows who sees this card on your workspace grid without widening record access.
        </V8Sub>
        <PillOptions items={SCOPES} active={viewerScope} onPick={onChangeViewerScope} />
      </section>

      <section className={styles.popupSection} aria-label="Public template sharing">
        <V8Cap>Template library</V8Cap>
        <div className={styles.shareRow}>
          <div>
            <strong>
              {sharedPublicly ? 'Shared as a public template' : 'Private to this workspace'}
            </strong>
            <V8Sub>
              Shares chart structure only, never donor names, amounts, or workspace records.
            </V8Sub>
          </div>
          {lockMsg ? (
            <span className={styles.lockNote}>{lockMsg}</span>
          ) : (
            <button
              type="button"
              className={sharedPublicly ? styles.ghostBtn : styles.primaryBtn}
              onClick={() => onToggleShare?.(!sharedPublicly)}
            >
              {sharedPublicly ? 'Unpublish template' : 'Share template'}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
