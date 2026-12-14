import { useCallback, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import { GlassButton } from '@components/ui/glass';
import Input from '@components/ui/Input';
import CustomSelect from '@components/ui/CustomSelect';
import { useAuthSession } from '@contexts/AuthContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import type { PhilV3Card } from '@/types/philV3Envelope';
import { TASK_ACTION_SCHEMA_VERSION, type TaskActionV1 } from '../../lam';
import { PreviewCardList } from './PreviewCardList';
import { WorkspaceBuildHandoff } from './WorkspaceBuildHandoff';
import { WorkspacePreviewReceipt } from './WorkspacePreviewReceipt';
import {
  announceCreatedPage,
  useWorkspacePreviewBeacon,
  useWorkspacePreviewCreate,
  type WorkspaceCreateState,
} from './useWorkspacePreviewCreate';
import {
  PREVIEW_AUDIENCES,
  audienceLabel,
  buildEditedDraft,
  cleanTitle,
  createPermission,
  editedFieldNames,
  initialEdits,
  isPreviewAudience,
  moveCard,
  removeCard,
  resolutionNoteFor,
  TITLE_MAX,
  type PreviewEdits,
  type WorkspacePreviewModel,
} from './workspacePreviewModel';
import styles from './philWorkspacePreview.module.css';

/**
 * Thread 8, "set up a workspace for our food pantry": the whole workspace in
 * chat before it exists. The name, purpose, starter cards, where the data comes
 * from, who sees it, who runs it and what is left for later. Change cards lets
 * the person rename it, remove or reorder cards and pick who sees it. Create
 * approves the staged draft with those edits through the existing staged-action
 * approval; Not now sets it aside. Nothing exists until Create (decision #12).
 * Dark behind `phil.workspace_preview`: the gate renders this only with the flag on.
 */
export interface PhilWorkspacePreviewCardProps {
  card: PhilV3Card;
  model: WorkspacePreviewModel;
  allowApply?: boolean;
  onNavigate?: (action: TaskActionV1, card: PhilV3Card) => void | Promise<void>;
}

/** Where a custom page lives: the Programs root, where the rail lists it. */
function openPagesAction(): TaskActionV1 {
  return {
    taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
    stepIndex: 0,
    intent: 'Open the new workspace page',
    actionKind: 'navigate',
    target: 'programs',
    args: { label: 'Open the new workspace' },
    risk: 'read_only',
  };
}

function statusNote(state: WorkspaceCreateState): string | null {
  if (state.phase === 'finding') return 'Finding this preview in your approvals.';
  if (state.phase === 'creating') return 'Creating the page and its cards.';
  if (state.phase === 'refused' || state.phase === 'closed' || state.phase === 'missing') {
    return state.note;
  }
  return null;
}

export function PhilWorkspacePreviewCard({
  card,
  model,
  allowApply = true,
  onNavigate,
}: PhilWorkspacePreviewCardProps) {
  const ws = useWorkspace() as { nonprofitId?: string; isAdminOrFounder?: boolean } | undefined;
  const auth = useAuthSession() as { user?: { id?: string | null } | null } | undefined;
  const nonprofitId = ws?.nonprofitId ?? '';
  const args = model.action.args as Record<string, unknown>;
  const { state, create, dismiss } = useWorkspacePreviewCreate(nonprofitId, args);
  const [edits, setEdits] = useState<PreviewEdits>(() => initialEdits(model));
  const [editing, setEditing] = useState(false);

  const permission = createPermission({
    userId: auth?.user?.id ?? null,
    isAdmin: ws?.isAdminOrFounder === true,
    requesterUserId: model.requesterUserId,
    allowApply,
  });
  const name = cleanTitle(edits.title);
  const open = !['created', 'dismissed', 'closed'].includes(state.phase);
  useWorkspacePreviewBeacon(model.cardId, name || model.title, model.colorId, open);

  const audienceOptions = useMemo(
    () =>
      PREVIEW_AUDIENCES.map((a) => ({ value: a, label: audienceLabel(a, model.coordinatorName) })),
    [model.coordinatorName],
  );
  const onMove = useCallback(
    (key: string, step: -1 | 1) => setEdits((e) => ({ ...e, cards: moveCard(e.cards, key, step) })),
    [],
  );
  const onRemove = useCallback(
    (key: string) => setEdits((e) => ({ ...e, cards: removeCard(e.cards, key) })),
    [],
  );
  const onCreate = () => {
    if (!name) return;
    const note = resolutionNoteFor(editedFieldNames(model, edits));
    setEditing(false);
    void create(buildEditedDraft({ ...edits, title: name }), note);
  };

  if (state.phase === 'dismissed') {
    return (
      <p className={styles.dismissed} data-testid="workspace-preview-dismissed">
        Set aside. Nothing was created.
      </p>
    );
  }

  const created = state.phase === 'created';
  const decidable = state.phase === 'ready' || state.phase === 'refused';
  const canCreate = decidable && permission.allowed && name.length > 0;
  const note = statusNote(state);

  return (
    <section
      className={styles.preview}
      aria-label={`Workspace preview: ${name || model.title}`}
      data-testid="workspace-preview"
      data-state={created ? 'created' : 'staged'}
    >
      <div className={styles.top}>
        <p className={styles.eyebrow}>Workspace preview</p>
        {created ? null : (
          <span className={styles.lock}>
            <Lock size={12} aria-hidden />
            Not created until you press Create
          </span>
        )}
      </div>
      {editing ? (
        <Input
          label="Name"
          value={edits.title}
          maxLength={TITLE_MAX}
          onChange={(e) => setEdits((prev) => ({ ...prev, title: e.target.value }))}
          error={name ? undefined : 'Give the workspace a name.'}
        />
      ) : (
        <h3 className={styles.title}>{name || model.title}</h3>
      )}
      {model.purpose ? <p className={styles.detail}>{model.purpose}</p> : null}
      <PreviewCardList cards={edits.cards} editing={editing} onMove={onMove} onRemove={onRemove} />
      <dl className={styles.facts}>
        {model.sources.length > 0 ? (
          <div className={styles.fact}>
            <dt>Where the data comes from</dt>
            <dd>{model.sources.join(', ')}</dd>
          </div>
        ) : null}
        <div className={styles.fact}>
          <dt>Who can see it</dt>
          <dd>
            {editing ? (
              <CustomSelect
                variant="inline"
                aria-label="Who can see it"
                value={edits.audience}
                options={audienceOptions}
                onChange={(e) => {
                  const next = e.target.value;
                  if (isPreviewAudience(next)) setEdits((prev) => ({ ...prev, audience: next }));
                }}
              />
            ) : (
              <span data-testid="workspace-preview-audience">
                {audienceLabel(edits.audience, model.coordinatorName)}
              </span>
            )}
          </dd>
        </div>
        {model.coordinatorName ? (
          <div className={styles.fact}>
            <dt>Run by</dt>
            <dd>{model.coordinatorName}</dd>
          </div>
        ) : null}
        {model.deferred.length > 0 ? (
          <div className={styles.fact}>
            <dt>Left for later</dt>
            <dd>{model.deferred.join('; ')}</dd>
          </div>
        ) : null}
      </dl>
      {created ? (
        <>
          <WorkspacePreviewReceipt
            committed={state.committed}
            sentCards={edits.cards.filter(
              (c) => !state.committed.handoff?.handedOffCards.includes(c.title),
            )}
            onOpen={() => {
              announceCreatedPage(state.committed, true);
              void onNavigate?.(openPagesAction(), card);
            }}
          />
          {state.committed.handoff ? (
            <WorkspaceBuildHandoff handoff={state.committed.handoff} />
          ) : null}
        </>
      ) : (
        <>
          <p className={styles.note}>{model.notice}</p>
          <div className={styles.controls}>
            <GlassButton
              type="button"
              size="md"
              tone="gold"
              disabled={!canCreate}
              onClick={onCreate}
              data-approval="required"
              data-testid="workspace-preview-create"
            >
              Create {name || model.title} workspace
            </GlassButton>
            <GlassButton
              type="button"
              size="md"
              tone="clear"
              disabled={!decidable || !allowApply}
              onClick={() => setEditing((v) => !v)}
              data-testid="workspace-preview-change"
            >
              {editing ? 'Done changing' : 'Change cards'}
            </GlassButton>
            <GlassButton
              type="button"
              size="md"
              tone="clear"
              disabled={state.phase === 'creating' || state.phase === 'dismissing'}
              onClick={() => void dismiss()}
              data-testid="workspace-preview-not-now"
            >
              Not now
            </GlassButton>
          </div>
          {decidable && permission.reason ? (
            <p className={styles.note} data-testid="workspace-preview-create-reason">
              {permission.reason}
            </p>
          ) : null}
          {note ? (
            <p className={styles.note} role="status" data-testid="workspace-preview-status">
              {note}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
