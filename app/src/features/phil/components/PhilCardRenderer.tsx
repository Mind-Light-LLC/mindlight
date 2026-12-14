import { brand } from '@styles/palette';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
import React from 'react';
import { PhilCitationPill } from './PhilCitationPill';
import { mapPhilCitationsToSourceCitations } from '../runtime/assistant-session/mapEnvelopeHelpers';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../lam';
import { splitCardActions, type CardNavAffordance } from './philCardActions';
import { PhilCardNavButton } from './PhilCardNavButton';
import { PhilGrantDecisionCard, PhilGrantExclusionsCard } from './PhilGrantDecisionCard';
import { PhilChangeRows } from './PhilChangeRows';
import { PhilCardFields } from './PhilCardFields';
import { PhilReviewChecksCard } from './review/PhilReviewChecksCard';
import { reviewChecksCardView } from './review/reviewChecksCardData';
import { PhilActivityDigestCard, activityDigestCardView } from './cards/activityDigest';
import { PhilActionReceiptNotice } from './PhilActionReceiptNotice';
import { WorkspacePreviewGate } from './workspacePreview/WorkspacePreviewGate';
import { isWorkspacePreviewCard } from './workspacePreview/workspacePreviewModel';
import {
  applyCardEdits,
  diffCardEdits,
  initialFieldValues,
  type CardFieldValue,
} from './philCardEdits';

const SCHEMA_ARCHETYPE_RE = /^(staged_proposal|data_table|document_diff|connector_setup)$/i;
const LazyPhilMountedSchemaCard = React.lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy-load schema card views and bridge out of NonprofitDashboardV2 chunk
  import('./schema-cards/PhilSchemaCardRenderer').then((m) => ({
    default: m.PhilMountedSchemaCard,
  })),
);

/**
 * PhilCardRenderer - generic renderer for the native v3 card framework
 * (`PhilCard`, PR #229). Renders by `kind` (form / draft / summary / cta + a
 * generic fallback for unknown kinds), so the structure stays extensible without
 * a renderer change.
 *
 * Governance contract (load-bearing): a card is a PROPOSAL. Rendering it executes
 * nothing. `actions` (LAM `TaskActionV1[]`, the single action contract) surface
 * via the EXISTING governed "Apply plan" affordance - the renderer delegates to
 * `onApplyActions`, which the host wires to the LAM runner (`runApplyPlan` in
 * `useLamTaskActionRunner`). The renderer never runs an action itself and never
 * forks the TaskAction shape.
 *
 * `fields` render as CONTROLLED inputs. Approve and Edit send the values on
 * screen: changed fields are patched into the actions with the change recorded on
 * `preconditions.humanEdits`, and an invalid edit is refused before anything is
 * sent (`philCardEdits.ts`).
 * `citations` render as the existing `PhilCitationPill` chips.
 *
 * The footer is ONE shell with FOUR kinds, split by `splitCardActions`: Open
 * (navigate), Edit (draft / form_patch / open_modal), Approve (commits_on_approve),
 * Watch (reserved; empty until a real watch action exists). Open stays a quiet
 * control tinted with the destination workspace's accent. Approve is the gold
 * commitment. Edit is a quieter sibling of Approve and still runs through
 * `onApplyActions` (no forked runner). Watch does not render when its pile is
 * empty, so the footer never offers a button whose press does nothing.
 * Navigation runs through `onNavigate` -> the host's `runNavigateOnly`, so the
 * closed catalog, the risk policy and the workspace `allowedTabs` are all still
 * enforced downstream; this renderer still executes nothing itself.
 */
export interface PhilCardRendererProps {
  card: PhilCard;
  /**
   * Governed apply handler for the card's `actions`. The host wires this to the
   * LAM runner so execution stays governance-gated. When omitted, the actions
   * render disabled (display only) - a card is still a valid proposal.
   */
  onApplyActions?: (actions: TaskActionV1[], card: PhilCard) => void | Promise<void>;
  /** When false, the apply affordance is disabled (read-only shared threads). */
  allowApply?: boolean;
  /**
   * Handler for a `navigate` step surfaced as an "Open X" control. The host wires
   * this to `runNavigateOnly`, which re-validates the target against the closed
   * catalog and the workspace `allowedTabs` before anything moves.
   *
   * Deliberately NOT gated by `allowApply`. That flag means "this is someone
   * else's shared thread, do not let the reader commit anything", and opening a
   * window in the reader's OWN workspace commits nothing: navigation is
   * `read_only` by construction in the LAM catalog, and the executor scopes it to
   * the reader's own allowed tabs. Omitted -> the control renders disabled.
   */
  onNavigate?: (action: TaskActionV1, card: PhilCard) => void | Promise<void>;
  /** Starts a normal Phil follow-up that stages this web result for saving. */
  onSaveGrantOpportunity?: (card: PhilCard) => void;
  /** Optional `data-testid` override (defaults to `phil-card`). */
  'data-testid'?: string;
}

const cardSurface: React.CSSProperties = {
  marginTop: '0.6rem',
  borderRadius: 16,
  border: '1px solid var(--ml-color-border-subtle, rgba(20, 18, 13, 0.08))',
  background: String(neutralGlass().background),
  boxShadow: '0 14px 36px rgba(20, 18, 13, 0.06)',
  overflow: 'hidden',
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: '0.6rem',
  padding: '0.85rem 1rem 0.5rem',
};

const kindBadgeStyle: React.CSSProperties = {
  fontSize: '0.62rem',
  fontWeight: 800,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: 'var(--ml-color-text-muted)',
};

const quietButtonStyle: React.CSSProperties = {
  fontSize: '0.8rem',
  fontWeight: 700,
  padding: '0.4rem 0.85rem',
  borderRadius: 9,
  border: '1px solid var(--ml-color-border-strong, rgba(20, 18, 13, 0.12))',
};

function CardShellButton(p: {
  testId: string;
  label: string;
  disabled: boolean;
  onClick: () => void;
  gold?: boolean;
}) {
  const bg = p.gold ? accentGlass(brand.gold).background : neutralGlass().background;
  const fg = p.disabled ? 'var(--ml-color-text-muted)' : 'var(--ml-color-text-primary)';
  return (
    <button
      type="button"
      data-testid={p.testId}
      disabled={p.disabled}
      onClick={p.onClick}
      style={{
        ...quietButtonStyle,
        marginLeft: p.gold ? 'auto' : 0,
        background: String(bg),
        color: fg,
        cursor: p.disabled ? 'not-allowed' : 'pointer',
      }}
    >
      {p.label}
    </button>
  );
}

export function PhilCardRenderer(props: PhilCardRendererProps) {
  // Card lane 4 (thread 8): the workspace preview, dark behind phil.workspace_preview.
  if (isWorkspacePreviewCard(props.card)) {
    return (
      <WorkspacePreviewGate
        card={props.card}
        allowApply={props.allowApply ?? true}
        onNavigate={props.onNavigate}
        fallback={<PhilCardBody {...props} />}
      />
    );
  }
  return <PhilCardBody {...props} />;
}

function PhilCardBody(props: PhilCardRendererProps) {
  const {
    card,
    onApplyActions,
    allowApply = true,
    onNavigate,
    onSaveGrantOpportunity,
    'data-testid': explicitTestId,
  } = props;
  const testId = explicitTestId ?? 'phil-card';
  const fields = Array.isArray(card.fields) ? card.fields : [];
  const [values, setValues] = React.useState(() => initialFieldValues(fields));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const onFieldChange = React.useCallback((key: string, value: CardFieldValue) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);
  if (card.kind === 'grant_opportunity') {
    return (
      <PhilGrantDecisionCard card={card} allowSave={allowApply} onSave={onSaveGrantOpportunity} />
    );
  }
  if (card.kind === 'grant_exclusions') return <PhilGrantExclusionsCard card={card} />;
  const reviewView = card.kind === 'review_checks' ? reviewChecksCardView(card) : null;
  if (reviewView) {
    return (
      <PhilReviewChecksCard
        card={card}
        view={reviewView}
        onApplyActions={onApplyActions}
        allowApply={allowApply}
      />
    );
  }
  const digestView = card.kind === 'activity_digest' ? activityDigestCardView(card) : null;
  if (digestView) {
    return <PhilActivityDigestCard card={card} view={digestView} onNavigate={onNavigate} />;
  }
  const rawArch = card.data?.archetype ?? card.data?.schemaArchetype;
  if (typeof rawArch === 'string' && SCHEMA_ARCHETYPE_RE.test(rawArch.trim())) {
    return (
      <React.Suspense fallback={null}>
        <LazyPhilMountedSchemaCard {...props} allowApply={allowApply} />
      </React.Suspense>
    );
  }

  const { navigations, approveActions, editActions, watchActions } = splitCardActions(card.actions);
  const citations = mapPhilCitationsToSourceCitations(card.citations);
  const showFields = card.kind === 'form' && fields.length > 0;
  const applyDisabled = !allowApply || !onApplyActions;
  const showFooter =
    navigations.length > 0 ||
    approveActions.length > 0 ||
    editActions.length > 0 ||
    watchActions.length > 0;
  /** Send the actions with the person's edits, or refuse and show why. */
  const applyWithEdits = (actions: typeof approveActions) => {
    if (!onApplyActions) return;
    if (!showFields) {
      void onApplyActions(actions, card);
      return;
    }
    const diff = diffCardEdits(fields, values);
    if (diff.ok === false) {
      setErrors(diff.errors);
      return;
    }
    setErrors({});
    void onApplyActions(applyCardEdits(actions, diff.changes), card);
  };
  const handleNavigate = onNavigate
    ? (nav: CardNavAffordance) => void onNavigate(nav.action, card)
    : undefined;

  return (
    <section
      style={cardSurface}
      data-testid={testId}
      data-card-kind={card.kind}
      data-card-id={card.id}
    >
      <header style={headerStyle}>
        <span
          style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--ml-color-text-primary)' }}
        >
          {card.title}
        </span>
        <span style={kindBadgeStyle} data-testid="phil-card-kind">
          {card.kind}
        </span>
      </header>

      {card.summary ? (
        <div
          style={{
            padding: '0 1rem 0.6rem',
            fontSize: '0.84rem',
            lineHeight: 1.55,
            color: 'var(--ml-color-text-muted)',
          }}
        >
          {card.summary}
        </div>
      ) : null}

      <PhilChangeRows data={card.data} />

      {showFields ? (
        <PhilCardFields fields={fields} values={values} errors={errors} onChange={onFieldChange} />
      ) : null}

      {citations.length > 0 ? (
        <div
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', padding: '0 1rem 0.7rem' }}
          data-testid="phil-card-citations"
        >
          {citations.map((cit) => (
            <PhilCitationPill
              key={cit.citationId}
              citationId={cit.citationId}
              label={cit.label}
              url={
                typeof (cit.raw as { url?: unknown } | undefined)?.url === 'string'
                  ? ((cit.raw as { url: string }).url ?? null)
                  : null
              }
              sourceClass={cit.sourceClass ?? null}
            />
          ))}
        </div>
      ) : null}

      {/* Card lane 3 (thread 3): the undo promise, dark behind phil.action_receipts. */}
      {approveActions.length > 0 ? <PhilActionReceiptNotice card={card} /> : null}

      {showFooter ? (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.45rem',
            padding: '0.5rem 1rem 0.85rem',
            borderTop: '1px solid var(--ml-color-border-subtle, rgba(20, 18, 13, 0.05))',
          }}
        >
          <div
            style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', minWidth: 0 }}
            data-testid="phil-card-navs"
          >
            {navigations.map((nav) => (
              <PhilCardNavButton key={nav.key} nav={nav} onActivate={handleNavigate} />
            ))}
            {editActions.length > 0 ? (
              <CardShellButton
                testId="phil-card-edit"
                label="Edit"
                disabled={applyDisabled}
                onClick={() => applyWithEdits(editActions)}
              />
            ) : null}
            {watchActions.length > 0 ? (
              <CardShellButton
                testId="phil-card-watch"
                label="Watch"
                disabled={applyDisabled}
                onClick={() => void onApplyActions?.(watchActions, card)}
              />
            ) : null}
          </div>

          {approveActions.length > 0 ? (
            <CardShellButton
              testId="phil-card-apply"
              label={card.kind === 'cta' ? 'Continue' : 'Approve'}
              disabled={applyDisabled}
              gold
              onClick={() => applyWithEdits(approveActions)}
            />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
