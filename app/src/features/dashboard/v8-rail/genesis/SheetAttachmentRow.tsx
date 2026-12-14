import { useRef } from 'react';
import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { GENESIS_COPY, removeSheetLabel, sheetChipDetail } from './genesisCopy';
import styles from './genesisTable.module.css';

export interface AttachedSheetSummary {
  name: string;
  rowCount: number;
  columnCount: number;
}

export interface SheetAttachmentRowProps {
  file: AttachedSheetSummary | null;
  onPick: (file: File) => void;
  onRemove: () => void;
  error: string | null;
  notice?: string | null;
  busy: boolean;
  disabled?: boolean;
}

const SHEET_ACCEPT = '.csv,.xlsx,.xls';

export function SheetAttachmentRow({
  file,
  onPick,
  onRemove,
  error,
  notice = null,
  busy,
  disabled = false,
}: SheetAttachmentRowProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={styles.sheetSection} data-testid="genesis-sheet-row">
      <div className={styles.sheetHeader}>
        <span className={styles.sheetLabel}>{GENESIS_COPY.sheet.sectionLabel}</span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={SHEET_ACCEPT}
        className={styles.srOnly}
        aria-label={GENESIS_COPY.sheet.attachButton}
        data-testid="genesis-sheet-input"
        disabled={disabled || busy}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          if (picked) onPick(picked);
        }}
      />
      {file ? (
        <div className={styles.fileChip} data-testid="genesis-sheet-chip">
          <span className={styles.fileTile} aria-hidden="true">
            <FileSpreadsheet size={13} />
          </span>
          <div className={styles.fileMeta}>
            <span className={styles.fileName}>{file.name}</span>
            <span className={styles.fileDetail}>
              {sheetChipDetail(file.rowCount, file.columnCount)}
            </span>
          </div>
          <button
            type="button"
            className={styles.fileRemove}
            aria-label={removeSheetLabel(file.name)}
            data-testid="genesis-sheet-remove"
            disabled={disabled || busy}
            onClick={onRemove}
          >
            <X size={13} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className={styles.sheetEmptyRow}>
          <button
            type="button"
            className={styles.sheetPickBtn}
            data-testid="genesis-sheet-pick"
            disabled={disabled || busy}
            onClick={() => inputRef.current?.click()}
          >
            <Upload size={12} aria-hidden="true" />
            <span>{GENESIS_COPY.sheet.attachButton}</span>
          </button>
          <span className={styles.sheetHelper}>
            {busy ? GENESIS_COPY.sheet.reading : GENESIS_COPY.sheet.attachHelper}
          </span>
        </div>
      )}
      {notice ? (
        <p className={styles.sheetNotice} role="status" data-testid="genesis-sheet-notice">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className={styles.sheetError} role="alert" data-testid="genesis-sheet-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
