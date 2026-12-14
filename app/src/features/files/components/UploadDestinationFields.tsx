import React from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import {
  DEFAULT_FOLDER_ID,
  DISCIPLINE_FOLDERS,
  DISCIPLINE_LABEL,
  DISCIPLINES,
  isDiscipline,
} from '@lib/disciplines';
import { colors, typography } from '@styles/tokens';
import { UNFILED_LABEL } from '../finder/finderModel';
import type { UploadTarget } from '../hooks/useWorkspaceFilesUpload';

/**
 * The destination the upload dialog proposes and the user can correct.
 *
 * Unfiled is a first-class choice in the discipline list, not the absence of
 * one. That is the difference between "we could not tell" and "we filed it under
 * Development because Development was first in the dropdown", and only the first
 * of those is true.
 */

export interface UploadDestinationFieldsProps {
  target: UploadTarget;
  disabled: boolean;
  /** Called with the corrected destination; the caller records the override. */
  onChange: (next: UploadTarget) => void;
}

const UNFILED_VALUE = '';

const labelStyle: React.CSSProperties = {
  fontSize: typography.xxs,
  fontWeight: 700,
  color: colors.textMuted,
};

const fieldStyle: React.CSSProperties = {
  padding: '0.45rem',
  borderRadius: 8,
  border: `1px solid ${colors.overlay10}`,
};

export function UploadDestinationFields({
  target,
  disabled,
  onChange,
}: UploadDestinationFieldsProps) {
  const folderOptions = target.discipline ? DISCIPLINE_FOLDERS[target.discipline] : [];

  return (
    <>
      <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
        <span style={labelStyle}>Discipline</span>
        <CustomSelect
          value={target.discipline ?? UNFILED_VALUE}
          aria-label="Discipline"
          onChange={(e) => {
            const raw = e.target.value;
            if (!isDiscipline(raw)) {
              onChange({ discipline: null, folder: null });
              return;
            }
            onChange({
              discipline: raw,
              folder: DISCIPLINE_FOLDERS[raw][0]?.id ?? DEFAULT_FOLDER_ID,
            });
          }}
          disabled={disabled}
          style={fieldStyle}
        >
          {DISCIPLINES.map((d) => (
            <option key={d} value={d}>
              {DISCIPLINE_LABEL[d]}
            </option>
          ))}
          {/* Last, because it is a holding place and not a category. */}
          <option value={UNFILED_VALUE}>{UNFILED_LABEL}</option>
        </CustomSelect>
      </label>

      {target.discipline ? (
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <span style={labelStyle}>Folder</span>
          <CustomSelect
            value={target.folder ?? DEFAULT_FOLDER_ID}
            aria-label="Folder"
            onChange={(e) => onChange({ discipline: target.discipline, folder: e.target.value })}
            disabled={disabled}
            style={fieldStyle}
          >
            {folderOptions.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </CustomSelect>
        </label>
      ) : null}
    </>
  );
}
