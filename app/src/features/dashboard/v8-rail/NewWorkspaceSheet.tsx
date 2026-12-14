// dialog-contract: exempt -- inline rail popover anchored beside the New workspace button, not a modal overlay
import { useEffect, useRef, useState } from 'react';
import { Plus, Sparkles, X } from 'lucide-react';
import { useMlScene } from '@hooks/useMlScene';
import {
  customWorkspaceRailVars,
  inferWorkspaceVisualIdentity,
  previewStarterWidgetTitles,
} from '@lib/workspaceVisualIdentity';
import { AppearanceFields } from './AppearanceFields';
import { GenesisSheet } from './genesis/GenesisSheet';
import type { GenesisSheetConfig } from './genesis/genesisTypes';
import v8Styles from './v8Rail.module.css';

export interface NewWorkspaceCreateAppearance {
  iconId: string;
  colorId: string;
}

export interface NewWorkspaceSheetProps {
  onClose: () => void;
  onCreate: (name: string, appearance: NewWorkspaceCreateAppearance) => void;
  orgName?: string | null;
  orgMission?: string | null;
  orgCategory?: string | null;
  genesis?: GenesisSheetConfig;
}

function LegacyNameSheet({
  onClose,
  onCreate,
  orgName,
  orgMission,
  orgCategory,
}: NewWorkspaceSheetProps) {
  const [name, setName] = useState('');
  const [iconOverride, setIconOverride] = useState<string | null>(null);
  const [colorOverride, setColorOverride] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const evening = useMlScene() === 'evening';
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const trimmed = name.trim();
  const sampleName = trimmed || 'Case Management';
  const resolved = inferWorkspaceVisualIdentity(
    { name: sampleName, orgName, orgMission, orgCategory },
    { iconId: iconOverride, colorId: colorOverride },
  );
  const starterTitles = previewStarterWidgetTitles({
    name: sampleName,
    orgName,
    orgMission,
    orgCategory,
  });
  const previewVars = customWorkspaceRailVars(resolved.colorId, evening);

  const submit = () => {
    if (!trimmed) return;
    const finalIdentity = inferWorkspaceVisualIdentity(
      { name: trimmed, orgName, orgMission, orgCategory },
      { iconId: iconOverride, colorId: colorOverride },
    );
    onCreate(trimmed, { iconId: finalIdentity.iconId, colorId: finalIdentity.colorId });
  };

  return (
    <section
      className={v8Styles.nwsh}
      data-cw="home"
      aria-label="Name your workspace"
      data-testid="grid-new-sheet"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <header className={v8Styles.nwshHeader}>
        <b>Name your workspace</b>
        <button
          type="button"
          className={v8Styles.nwshClose}
          aria-label="Close"
          data-testid="grid-new-close"
          onClick={onClose}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </header>
      <p className={v8Styles.nwshDesc}>
        It gets an icon, accent color, and starter widgets matched to{' '}
        {orgName?.trim() || 'your organization'}.
      </p>
      <AppearanceFields
        name={name}
        onNameChange={setName}
        onSubmit={submit}
        resolved={resolved}
        previewVars={previewVars}
        evening={evening}
        pickerOpen={pickerOpen}
        onTogglePicker={() => setPickerOpen((prev) => !prev)}
        onPickColor={setColorOverride}
        onPickIcon={setIconOverride}
        inputRef={inputRef}
        placeholder="For example, Case Management"
      />
      <div className={v8Styles.nwshStarterBox} style={previewVars} data-testid="grid-new-starters">
        <div className={v8Styles.nwshStarterHead}>
          <Sparkles size={12} aria-hidden="true" />
          <span>Starter widgets for {sampleName}</span>
        </div>
        <div className={v8Styles.nwshStarterChips}>
          {starterTitles.map((title) => (
            <span key={title} className={v8Styles.nwshStarterChip}>
              {title}
            </span>
          ))}
        </div>
      </div>
      <footer className={v8Styles.nwshFooter}>
        <button
          type="button"
          className={v8Styles.btnSm}
          data-testid="grid-new-cancel"
          onClick={onClose}
        >
          Cancel
        </button>
        <button
          type="button"
          className={`${v8Styles.btnSm} ${v8Styles.btnPri}`}
          data-testid="grid-new-create"
          disabled={!trimmed}
          onClick={submit}
        >
          <Plus size={14} aria-hidden="true" />
          <span>Create</span>
        </button>
      </footer>
    </section>
  );
}

export function NewWorkspaceSheet(props: NewWorkspaceSheetProps) {
  if (props.genesis) {
    return <GenesisSheet {...props} genesis={props.genesis} />;
  }
  return <LegacyNameSheet {...props} />;
}
