import { neutralGlass } from '@styles/accentGlass';
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { assistantActions } from '@api';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { focusableWithin } from '@components/ui/modal/overlayRuntime';
import { trackEvent } from '@lib/monitoring';
import { useWorkspacePhilSignals } from '../../contexts/WorkspacePhilSignalsContext';
import { dispatchDashboardTabNavigation } from '../../runtime/philUiActionBus';
import { usePhilWorkBuilder } from '../hooks/usePhilWorkBuilder';
import type { PhilWorkBuilderDefinition } from '../types';
import { WorkBuilderExtractionReview } from './WorkBuilderExtractionReview';
import { WorkBuilderFooterActions } from './WorkBuilderFooterActions';
import { WorkBuilderHeader } from './WorkBuilderHeader';
import { WorkBuilderSectionNav } from './WorkBuilderSectionNav';
import { WorkBuilderSectionPanel } from './WorkBuilderSectionPanel';
import { WorkBuilderWritePreview } from './WorkBuilderWritePreview';

function resolveCreatedProgramId(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const root = data as Record<string, unknown>;

  const nested = root.program;
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    const pid = (nested as { id?: unknown }).id;
    if (typeof pid === 'string' && /^[a-f0-9-]{20,}$/i.test(pid.trim())) return pid.trim();
  }

  const top = typeof root.id === 'string' ? root.id.trim() : null;
  if (!top || !/^[a-f0-9-]{20,}$/i.test(top)) return null;

  const programHints = [
    'kpis',
    'workspace_config',
    'beneficiaries_served',
    'category',
    'start_date',
  ].some((k) => k in root);
  if (programHints) return top;
  if (
    typeof root.name === 'string' &&
    root.name.trim().length > 0 &&
    typeof root.status === 'string'
  ) {
    return top;
  }

  return null;
}

type PhilWorkBuilderModalProps = {
  definition: PhilWorkBuilderDefinition;
  seedValues?: Record<string, unknown>;
  nonprofitId: string | null | undefined;
  conversationId: string | null;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  allowSubmit: boolean;
  onClose: () => void;
};

/**
 * Phil's guided builder for a program, campaign or event, mounted only while
 * open.
 *
 * On the Modal contract since 2026-09-02 (D1.1c): portalled to `document.body`
 * (it was painting at z-index 90 inside the workspace column, under the Phil
 * sheet that raises it), layered on the `modal` rung and promoted above the
 * sheet by nesting depth, labelled by the definition title, focus on the first
 * control and restored to the opener on close, Escape closes the topmost
 * overlay only.
 */
export function PhilWorkBuilderModal({
  definition,
  seedValues = {},
  nonprofitId,
  conversationId,
  userId,
  userEmail,
  userName,
  allowSubmit,
  onClose,
}: PhilWorkBuilderModalProps) {
  const { bumpTabSignal } = useWorkspacePhilSignals();
  const builder = usePhilWorkBuilder(definition, seedValues);
  const cardRef = useRef<HTMLDivElement>(null);
  const firstControlRef = useRef<HTMLElement | null>(null);
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(true, depth);
  useScrollLock(true);
  useEscapeToClose(true, overlayId, onClose, true);
  useLayoutEffect(() => {
    firstControlRef.current = cardRef.current
      ? (focusableWithin(cardRef.current)[0] ?? null)
      : null;
  }, []);
  useFocusTrap(true, cardRef, firstControlRef);

  const activeSection = useMemo(
    () =>
      definition.sections.find((section) => section.id === builder.activeSectionId) ??
      definition.sections[0],
    [builder.activeSectionId, definition.sections],
  );
  const canSubmit =
    allowSubmit && Boolean(nonprofitId) && builder.missingRequiredFieldIds.length === 0;

  const handleSubmit = async () => {
    if (!nonprofitId) {
      builder.setError('Missing workspace. Refresh and try again.');
      return;
    }
    builder.setSubmitState('submitting');
    builder.setError(null);
    const result = await assistantActions.execute(
      definition.assistantAction,
      builder.buildActionPayload(),
      nonprofitId,
      {
        userId: userId || undefined,
        userEmail: userEmail || undefined,
        userName: userName || undefined,
        conversationId,
        assistantKey: definition.assistantAuditKey,
      },
      { fromAiToolSuggestion: false },
    );
    if (!result.success) {
      builder.setSubmitState('error');
      builder.setError(result.message);
      return;
    }
    builder.setSubmitState('submitted');
    window.dispatchEvent(
      new CustomEvent('show-toast', { detail: { message: result.message, type: 'success' } }),
    );
    bumpTabSignal(definition.modeKey, 1);
    if (definition.assistantAction === 'program-create') {
      const pid = resolveCreatedProgramId(result.data);
      if (pid) {
        trackEvent('program_workspace_created', {
          nonprofit_id: nonprofitId,
          program_id: pid,
          pathway: 'phil_work_builder_immediate',
        });
      }
      dispatchDashboardTabNavigation('programs:directory', 'Open Programs');
    } else {
      dispatchDashboardTabNavigation(definition.modeKey, `Open ${definition.title}`);
    }
    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: resolvedZIndex,
          background: 'rgba(15, 23, 42, 0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.25rem',
        }}
      >
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-label={definition.title}
          tabIndex={-1}
          style={{
            width: 'min(1040px, 96vw)',
            maxHeight: '92vh',
            overflow: 'auto',
            borderRadius: 24,
            background: String(neutralGlass().background),
            boxShadow: '0 24px 80px rgba(15, 23, 42, 0.25)',
            padding: '1.25rem',
            display: 'grid',
            gap: '1rem',
            outline: 'none',
          }}
        >
          <WorkBuilderHeader definition={definition} onClose={onClose} />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '220px minmax(0, 1fr) 230px',
              gap: '1rem',
            }}
          >
            <WorkBuilderSectionNav
              sections={definition.sections}
              activeSectionId={builder.activeSectionId}
              missingRequiredFieldIds={builder.missingRequiredFieldIds}
              onSelect={builder.setActiveSectionId}
            />
            <div
              style={{
                borderRadius: 18,
                border: '1px solid rgba(15,23,42,0.08)',
                background: String(neutralGlass().background),
                padding: '1rem',
                display: 'grid',
                gap: '1rem',
              }}
            >
              {activeSection ? (
                <WorkBuilderSectionPanel
                  section={activeSection}
                  values={builder.values}
                  onChange={(fieldId, value) => {
                    builder.updateValue(fieldId, value);
                    if (fieldId === 'sourceDocumentText') builder.extractFromSource(value);
                  }}
                />
              ) : null}
              <WorkBuilderExtractionReview
                suggestions={builder.suggestions}
                onAccept={builder.acceptSuggestion}
              />
              {builder.error ? (
                <div style={{ fontSize: '0.78rem', color: 'var(--ml-color-danger-ink, #b91c1c)' }}>
                  {builder.error}
                </div>
              ) : null}
            </div>
            <WorkBuilderWritePreview
              definition={definition}
              missingRequiredFieldIds={builder.missingRequiredFieldIds}
            />
          </div>
          <WorkBuilderFooterActions
            submitState={builder.submitState}
            canSubmit={canSubmit}
            onCancel={onClose}
            onSubmit={handleSubmit}
          />
        </div>
      </div>
    </ModalDepthContext.Provider>,
    document.body,
  );
}
