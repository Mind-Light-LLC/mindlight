import {
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useMlScene } from '@hooks/useMlScene';
import {
  customWorkspaceRailVars,
  inferWorkspaceVisualIdentity,
  previewStarterWidgetTitles,
} from '@lib/workspaceVisualIdentity';
import { AppearanceFields } from '../AppearanceFields';
import v8Styles from '../v8Rail.module.css';
import { ColumnsTable } from './ColumnsTable';
import {
  GENESIS_COPY,
  genesisErrorMessage,
  proposedAnnouncement,
  provenanceSentence,
} from './genesisCopy';
import { createInitialGenesisState, genesisReducer, isDescriptionStale } from './genesisReducer';
import {
  GENESIS_MAX_DESCRIPTION,
  type GenesisCapabilities,
  type GenesisCreateInput,
} from './genesisTypes';
import { readSheetColumns } from './readSheetColumns';
import { SheetAttachmentRow } from './SheetAttachmentRow';
import { StarterCardList } from './StarterCardList';
import { useGenesisProposal } from './useGenesisProposal';
import genesisStyles from './genesis.module.css';
import tableStyles from './genesisTable.module.css';

export interface DescribePaneSeed {
  name: string;
  iconId: string;
  colorId: string;
}

export interface DescribePaneProps {
  onClose: () => void;
  onCreateGenesis: (input: GenesisCreateInput) => void;
  orgName?: string | null;
  orgMission?: string | null;
  orgCategory?: string | null;
  nonprofitId?: string | null;
  capabilities?: GenesisCapabilities;
  initialSeed?: DescribePaneSeed | null;
  onPreviewVarsChange?: (vars: CSSProperties) => void;
}

const DEFAULT_CAPABILITIES: GenesisCapabilities = { customLists: false };

export function DescribePane({
  onClose,
  onCreateGenesis,
  orgName,
  orgMission,
  orgCategory,
  nonprofitId,
  capabilities = DEFAULT_CAPABILITIES,
  initialSeed = null,
  onPreviewVarsChange,
}: DescribePaneProps) {
  const workspaceCtx = useWorkspace();
  const ctxOrgId =
    typeof workspaceCtx.nonprofitId === 'string'
      ? workspaceCtx.nonprofitId
      : typeof workspaceCtx.dashboardNonprofitId === 'string'
        ? workspaceCtx.dashboardNonprofitId
        : null;
  const resolvedNonprofitId = nonprofitId ?? ctxOrgId;

  const [state, dispatch] = useReducer(genesisReducer, capabilities, createInitialGenesisState);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [sheetNotice, setSheetNotice] = useState<string | null>(null);
  const [totalColumnCount, setTotalColumnCount] = useState<number | undefined>(undefined);

  const evening = useMlScene() === 'evening';
  const describeRef = useRef<HTMLTextAreaElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const { askPhil, abort } = useGenesisProposal({ nonprofitId: resolvedNonprofitId, dispatch });

  useEffect(() => {
    describeRef.current?.focus();
    return () => abort();
  }, [abort]);

  useEffect(() => {
    if (!initialSeed) return;
    dispatch({ type: 'EDIT_NAME', value: initialSeed.name });
    dispatch({ type: 'EDIT_ICON', iconId: initialSeed.iconId });
    dispatch({ type: 'EDIT_COLOR', colorId: initialSeed.colorId });
  }, [initialSeed]);

  const trimmedName = state.name.trim();
  const sampleName = trimmedName || 'Case Management';
  const hasExplicitIcon = state.touched.iconId || state.proposal !== null;
  const hasExplicitColor = state.touched.colorId || state.proposal !== null;

  const resolved = inferWorkspaceVisualIdentity(
    { name: sampleName, orgName, orgMission, orgCategory },
    {
      iconId: hasExplicitIcon ? state.iconId : null,
      colorId: hasExplicitColor ? state.colorId : null,
    },
  );
  const previewVars = useMemo(
    () => customWorkspaceRailVars(resolved.colorId, evening),
    [resolved.colorId, evening],
  );

  useEffect(() => {
    onPreviewVarsChange?.(previewVars);
  }, [onPreviewVarsChange, previewVars]);

  const legacyStarterTitles = previewStarterWidgetTitles({
    name: sampleName,
    orgName,
    orgMission,
    orgCategory,
  });

  const philPick = Boolean(state.proposal && resolved.colorId === state.proposal.colorId);
  const hasInput = state.description.trim().length > 0 || state.sheet !== null;
  const stale = isDescriptionStale(state);
  const busyPhase = state.phase === 'proposing' || state.phase === 'confirming';
  const canAskPhil = hasInput && !busyPhase && (state.phase === 'idle' || stale);

  const triggerAskPhil = () => {
    if (!canAskPhil) return;
    void askPhil({ description: state.description, sheet: state.sheet, columns: state.columns });
  };

  const handleDescribeKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (!e.shiftKey || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      triggerAskPhil();
    }
  };

  const handlePickSheet = async (file: File) => {
    setSheetBusy(true);
    setSheetError(null);
    setSheetNotice(null);
    const result = await readSheetColumns(file);
    setSheetBusy(false);
    if (result.ok === false) {
      setSheetError(GENESIS_COPY.sheet.errors[result.reason]);
      return;
    }
    setTotalColumnCount(result.totalColumnCount);
    if (result.columnsTruncated) setSheetNotice(GENESIS_COPY.sheet.errors.too_many_columns);
    else if (result.rowsTruncated) setSheetNotice(GENESIS_COPY.sheet.errors.too_many_rows);
    dispatch({ type: 'ATTACH_SHEET', sheet: result.preview });
  };

  const handleRemoveSheet = () => {
    setSheetError(null);
    setSheetNotice(null);
    setTotalColumnCount(undefined);
    dispatch({ type: 'REMOVE_SHEET' });
  };

  const handleCreate = () => {
    if (!trimmedName || busyPhase) return;
    const finalIdentity = inferWorkspaceVisualIdentity(
      { name: trimmedName, orgName, orgMission, orgCategory },
      {
        iconId: hasExplicitIcon ? state.iconId : null,
        colorId: hasExplicitColor ? state.colorId : null,
      },
    );
    dispatch({ type: 'CREATE' });
    try {
      const base = {
        name: trimmedName,
        iconId: finalIdentity.iconId,
        colorId: finalIdentity.colorId,
      };
      if (state.proposal) {
        onCreateGenesis({
          ...base,
          payload: {
            cards: state.cards.filter((card) => card.checked),
            columns: state.columns,
            sheetFileName: state.sheet?.fileName ?? null,
            provenance: state.proposal.provenance,
            editedFields: state.editedFields,
          },
        });
      } else {
        onCreateGenesis(base);
      }
      dispatch({ type: 'CREATE_OK' });
    } catch {
      dispatch({ type: 'CREATE_FAILED', code: 'create_failed' });
    }
  };

  const handleRetry = () => {
    if (state.errorCode === 'create_failed') {
      dispatch({ type: 'DISMISS' });
      return;
    }
    void askPhil({ description: state.description, sheet: state.sheet, columns: state.columns });
  };

  const statusText =
    state.phase === 'proposing'
      ? GENESIS_COPY.status.proposing
      : state.phase === 'proposed' && state.proposal
        ? proposedAnnouncement(state.name || state.proposal.name, state.cards.length)
        : null;
  const isEdited = state.phase === 'editing' || state.editedFields.length > 0;

  return (
    <>
      <div className={tableStyles.describeWrap}>
        <label htmlFor="nw-describe" className={tableStyles.srOnly}>
          {GENESIS_COPY.description.label}
        </label>
        <textarea
          ref={describeRef}
          id="nw-describe"
          rows={2}
          maxLength={GENESIS_MAX_DESCRIPTION}
          value={state.description}
          placeholder={GENESIS_COPY.description.placeholder}
          aria-describedby={statusText ? 'genesis-status-line' : undefined}
          data-testid="genesis-describe-input"
          className={tableStyles.describeBox}
          onChange={(e) => dispatch({ type: 'EDIT_DESCRIPTION', value: e.target.value })}
          onKeyDown={handleDescribeKeyDown}
        />
      </div>

      <AppearanceFields
        name={state.name}
        onNameChange={(value) => dispatch({ type: 'EDIT_NAME', value })}
        onSubmit={handleCreate}
        resolved={resolved}
        previewVars={previewVars}
        evening={evening}
        pickerOpen={pickerOpen}
        onTogglePicker={() => setPickerOpen((prev) => !prev)}
        onPickColor={(colorId) => dispatch({ type: 'EDIT_COLOR', colorId })}
        onPickIcon={(iconId) => dispatch({ type: 'EDIT_ICON', iconId })}
        inputRef={nameInputRef}
        placeholder="For example, Housing Placements"
        philPick={philPick}
      />

      <SheetAttachmentRow
        file={
          state.sheet
            ? {
                name: state.sheet.fileName,
                rowCount: state.sheet.rowCount,
                columnCount: state.columns.length,
              }
            : null
        }
        onPick={(file) => void handlePickSheet(file)}
        onRemove={handleRemoveSheet}
        error={sheetError}
        notice={sheetNotice}
        busy={sheetBusy}
        disabled={busyPhase}
      />

      {state.sheet && state.columns.length > 0 ? (
        <ColumnsTable
          columns={state.columns}
          fileName={state.sheet.fileName}
          sheetName={state.sheet.sheetName}
          totalColumnCount={totalColumnCount}
          disabled={busyPhase}
          onChange={(index, column) => dispatch({ type: 'EDIT_COLUMN', index, column })}
        />
      ) : null}

      <StarterCardList
        workspaceName={sampleName}
        previewVars={previewVars}
        loading={state.phase === 'proposing'}
        hasProposal={state.proposal !== null}
        cards={state.cards}
        cannotShow={state.cannotShow}
        legacyStarterTitles={legacyStarterTitles}
        customListsEnabled={capabilities.customLists}
        onToggleCard={(key, checked) => dispatch({ type: 'TOGGLE_CARD', key, checked })}
        onCreateList={(topic) => dispatch({ type: 'CONVERT_CANNOT_SHOW', topic })}
      />

      {statusText ? (
        <p
          id="genesis-status-line"
          role="status"
          aria-live="polite"
          className={tableStyles.statusLine}
          data-testid="genesis-status"
        >
          {statusText}
        </p>
      ) : null}

      {state.phase === 'cannot_build' ? (
        <div className={tableStyles.cannotBuildBox} data-testid="genesis-cannot-build">
          <p className={tableStyles.cannotBuildTitle}>{GENESIS_COPY.status.cannotBuildTitle}</p>
          {state.cannotBuildReason ? <span>{state.cannotBuildReason}</span> : null}
          <div className={tableStyles.alertActions}>
            <button
              type="button"
              className={v8Styles.btnSm}
              onClick={() => {
                dispatch({ type: 'EDIT_DESCRIPTION', value: state.description });
                describeRef.current?.focus();
              }}
            >
              {GENESIS_COPY.status.cannotBuildEdit}
            </button>
            <button
              type="button"
              className={v8Styles.btnSm}
              onClick={() => nameInputRef.current?.focus()}
            >
              {GENESIS_COPY.status.cannotBuildBlank}
            </button>
          </div>
        </div>
      ) : null}

      {state.phase === 'error' ? (
        <div role="alert" className={tableStyles.alertBox} data-testid="genesis-error">
          <span>{genesisErrorMessage(state.errorCode)}</span>
          <div className={tableStyles.alertActions}>
            <button type="button" className={v8Styles.btnSm} onClick={handleRetry}>
              {GENESIS_COPY.status.retry}
            </button>
          </div>
        </div>
      ) : null}

      {state.proposal ? (
        <p className={tableStyles.provenance} data-testid="grid-new-provenance">
          <Sparkles size={12} className={tableStyles.provenanceIcon} aria-hidden="true" />
          <span>{provenanceSentence(state.sheet?.fileName ?? null, isEdited)}</span>
        </p>
      ) : null}

      <footer className={genesisStyles.footer}>
        <button
          type="button"
          className={v8Styles.btnSm}
          data-testid="grid-new-cancel"
          onClick={onClose}
        >
          {GENESIS_COPY.footer.cancel}
        </button>
        {canAskPhil ? (
          <button
            type="button"
            className={v8Styles.btnSm}
            data-testid="genesis-ask-phil"
            onClick={triggerAskPhil}
          >
            <Sparkles size={13} aria-hidden="true" />
            <span>{stale ? GENESIS_COPY.footer.askPhilAgain : GENESIS_COPY.footer.askPhil}</span>
          </button>
        ) : null}
        <button
          type="button"
          className={`${v8Styles.btnSm} ${v8Styles.btnAccent}`}
          data-testid="grid-new-create"
          disabled={!trimmedName || busyPhase}
          onClick={handleCreate}
        >
          <Plus size={14} aria-hidden="true" />
          <span>{GENESIS_COPY.footer.create}</span>
        </button>
      </footer>
    </>
  );
}
