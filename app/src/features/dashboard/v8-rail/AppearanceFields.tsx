import type { CSSProperties, RefObject } from 'react';
import { Palette, Sparkles } from 'lucide-react';
import {
  WORKSPACE_COLOR_OPTIONS,
  WORKSPACE_ICON_OPTIONS,
  type ResolvedWorkspaceIdentity,
} from '@lib/workspaceVisualIdentity';
import genesisStyles from './genesis/genesis.module.css';
import v8Styles from './v8Rail.module.css';

export interface AppearanceFieldsProps {
  name: string;
  onNameChange: (next: string) => void;
  onSubmit?: () => void;
  resolved: ResolvedWorkspaceIdentity;
  previewVars: CSSProperties;
  evening: boolean;
  pickerOpen: boolean;
  onTogglePicker: () => void;
  onPickColor: (colorId: string) => void;
  onPickIcon: (iconId: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  placeholder: string;
  philPick?: boolean;
}

export function AppearanceFields({
  name,
  onNameChange,
  onSubmit,
  resolved,
  previewVars,
  evening,
  pickerOpen,
  onTogglePicker,
  onPickColor,
  onPickIcon,
  inputRef,
  placeholder,
  philPick = false,
}: AppearanceFieldsProps) {
  const trimmed = name.trim();
  const PreviewIcon = resolved.Icon;

  return (
    <>
      <div className={v8Styles.nwshInputRow} style={previewVars}>
        <button
          type="button"
          className={v8Styles.nwshPreviewBtn}
          aria-label={`Customize workspace icon and color (${resolved.color.label})`}
          aria-expanded={pickerOpen}
          title="Click to customize icon and color"
          data-testid="grid-new-preview-toggle"
          data-icon-id={resolved.iconId}
          data-color-id={resolved.colorId}
          onClick={onTogglePicker}
        >
          <PreviewIcon size={16} aria-hidden="true" />
        </button>
        <input
          ref={inputRef}
          type="text"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && onSubmit) {
              e.preventDefault();
              onSubmit();
            }
          }}
          placeholder={placeholder}
          aria-label="Workspace name"
          data-testid="grid-new-name"
          className={trimmed ? `${v8Styles.nq} ${v8Styles.nqOn}` : v8Styles.nq}
        />
      </div>
      <div className={v8Styles.nwshQuickSwatches} role="group" aria-label="Workspace color">
        {WORKSPACE_COLOR_OPTIONS.map((swatch) => {
          const selected = resolved.colorId === swatch.id;
          return (
            <button
              key={swatch.id}
              type="button"
              className={v8Styles.nwshSwatch}
              aria-pressed={selected}
              aria-label={swatch.label}
              title={swatch.label}
              data-testid={`grid-new-color-${swatch.id}`}
              style={{ backgroundColor: evening ? swatch.eveningHex : swatch.morningHex }}
              onClick={() => onPickColor(swatch.id)}
            />
          );
        })}
        {philPick ? (
          <span
            className={genesisStyles.philPick}
            style={previewVars}
            data-testid="grid-new-phil-pick"
          >
            <Sparkles size={11} aria-hidden="true" />
            <span>{"Phil's pick"}</span>
          </span>
        ) : null}
        <button
          type="button"
          className={v8Styles.nwshIconToggleLink}
          aria-expanded={pickerOpen}
          data-testid="grid-new-icons-btn"
          onClick={onTogglePicker}
        >
          <Palette size={12} aria-hidden="true" />
          <span>{pickerOpen ? 'Hide icons' : 'Icons'}</span>
        </button>
      </div>
      {pickerOpen ? (
        <div
          className={v8Styles.nwshIconGrid}
          role="group"
          aria-label="Workspace icon"
          data-testid="grid-new-icon-grid"
        >
          {WORKSPACE_ICON_OPTIONS.map((opt) => {
            const OptIcon = opt.Icon;
            const selected = resolved.iconId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                className={v8Styles.nwshIconCell}
                aria-pressed={selected}
                aria-label={opt.label}
                title={opt.label}
                data-testid={`grid-new-icon-${opt.id}`}
                style={selected ? previewVars : undefined}
                onClick={() => onPickIcon(opt.id)}
              >
                <OptIcon size={15} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      ) : null}
    </>
  );
}
