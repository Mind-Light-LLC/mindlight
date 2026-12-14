/**
 * Inline Phil chat card: upload a spreadsheet (CSV, TSV, ODS, or Excel .xlsx / .xls),
 * inspect multi-sheet workbooks and stacked sub-tables, and review Nonprofit Canonical
 * Model (NCM) column mappings before confirming import. No `any`. No em dashes.
 */
import React, { useEffect, useState } from 'react';
import { neutralGlass } from '@styles/accentGlass';
import { semantic, tint, workspaceAccent } from '@styles/palette';
import { PhilCardShell } from './PhilCardShell';
import {
  PHIL_SPREADSHEET_ACCEPT,
  createUploadFromWorkbook,
  parsePhilSpreadsheetFile,
  pillTabStyle,
  selectSubTableState,
  selectWorksheetState,
  type WorkbookSelectionState,
} from './philSpreadsheetWorkbook';

export type SpreadsheetUploadResult = WorkbookSelectionState;

export type CanonicalMappedFieldPreview = {
  object: string;
  field: string;
  sourceHeader: string;
  origin?: 'profile' | 'inferred' | 'default';
};

export type SensitiveMappedWarning = { object: string; field: string; header: string };

export type CanonicalMappingPreviewPlan = {
  profileLabel?: string | null;
  requiresHumanConfirmation?: boolean;
  mappedFields: CanonicalMappedFieldPreview[];
  unmappedHeaders: string[];
  sensitiveMapped?: SensitiveMappedWarning[];
  sampleRows?: Array<Record<string, string | number | boolean | null>>;
};

export type PhilSpreadsheetUploadCardProps = {
  onParsed: (result: SpreadsheetUploadResult) => void;
  disabled?: boolean;
  initialUpload?: SpreadsheetUploadResult | null;
  previewPlan?: CanonicalMappingPreviewPlan | null;
  onConfirmImport?: (
    result: SpreadsheetUploadResult,
    confirmedMappings: CanonicalMappedFieldPreview[],
  ) => void;
  onCancel?: () => void;
};

const BG = String(neutralGlass('surface').background);
const INK = 'var(--scene-ink, var(--ml-color-text-primary))';
const MUTED = 'var(--scene-ink-muted, var(--ml-color-text-muted))';
const BD = '1px solid var(--scene-border, var(--ml-color-border-subtle))';
const BDS = '1px solid var(--scene-border, var(--ml-color-border-strong))';
const BTN = 'rounded-md px-sm py-2 text-xs font-medium';
const ROW_CLS = 'flex items-center justify-between gap-2 rounded-md px-sm py-2 text-xs';
const tone = (hex: string, color: string): React.CSSProperties => ({
  border: `1px solid ${tint(hex, 0.35)}`,
  background: tint(hex, 0.08),
  color,
});
const S: Record<string, React.CSSProperties> = {
  alert: tone(semantic.danger, `var(--ml-color-danger, ${semantic.dangerDeep})`),
  warn: tone(semantic.warning, INK),
  drop: {
    border: '1px dashed var(--scene-border, var(--ml-color-border-strong))',
    background: BG,
    color: MUTED,
  },
  sub: { border: BD, background: BG, color: MUTED },
  row: { border: BD },
  input: {
    border: BDS,
    background: 'var(--scene-surface-card, var(--ml-color-surface-elevated))',
    color: INK,
  },
  cancel: { border: BDS, background: BG, color: INK },
  confirm: {
    background: `var(--ml-color-success, ${semantic.successDeep})`,
    color: 'var(--ml-color-success-ink, var(--scene-surface-card))',
  },
};

export const PhilSpreadsheetUploadCard: React.FC<PhilSpreadsheetUploadCardProps> = (props) => {
  const { onParsed, disabled = false, initialUpload = null, previewPlan = null } = props;
  const { onConfirmImport, onCancel } = props;
  const [upload, setUpload] = useState<SpreadsheetUploadResult | null>(initialUpload);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [editableMappings, setEditableMappings] = useState<CanonicalMappedFieldPreview[]>(
    () => previewPlan?.mappedFields ?? [],
  );
  useEffect(() => {
    if (previewPlan?.mappedFields) setEditableMappings(previewPlan.mappedFields);
  }, [previewPlan]);
  const sheets = upload?.sheets;
  const activeSheet = sheets?.find((s) => s.sheetName === upload?.selectedSheetName) ?? sheets?.[0];
  const activeTable =
    activeSheet?.detectedTables.find((t) => t.tableId === upload?.selectedTableId) ??
    activeSheet?.detectedTables[0];
  const totalRows = sheets ? sheets.reduce((sum, s) => sum + s.rowCount, 0) : 0;
  const commit = (next: SpreadsheetUploadResult) => {
    setUpload(next);
    onParsed(next);
  };
  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const next = createUploadFromWorkbook(await parsePhilSpreadsheetFile(file));
      if (!next) setErrorMessage('The selected file has no readable headers or data rows.');
      else commit(next);
    } catch {
      setErrorMessage('Could not read the selected spreadsheet file.');
    }
  };
  const resetUpload = () => {
    setUpload(null);
    setErrorMessage(null);
    onCancel?.();
  };
  const setMapCol = (idx: number, sourceHeader: string) =>
    setEditableMappings((p) => p.map((it, i) => (i === idx ? { ...it, sourceHeader } : it)));
  const confirm = () =>
    onConfirmImport ? onConfirmImport(upload!, editableMappings) : onParsed(upload!);
  const sampleRows = (
    previewPlan?.sampleRows?.length ? previewPlan.sampleRows : (upload?.rows ?? [])
  ).slice(0, 3);
  const provenanceText = previewPlan?.requiresHumanConfirmation
    ? 'AI-proposed canonical mapping (requires human review)'
    : previewPlan?.profileLabel
      ? `Authored connector profile: ${previewPlan.profileLabel}`
      : 'Canonical column review';

  const headerBadge = upload ? (
    <>
      {upload.isMultiSheetWorkbook && sheets && (
        <span
          data-testid="whole-workbook-summary-badge"
          className="rounded-full border px-sm text-xs font-semibold"
          style={{ ...pillTabStyle(true), paddingTop: '0.15rem', paddingBottom: '0.15rem' }}
        >
          Whole Workbook Summary ({sheets.length} sheets, {totalRows} total rows)
        </span>
      )}
      <span
        className="rounded-full px-sm text-xs font-medium"
        style={{ ...S.sub, paddingTop: '0.15rem', paddingBottom: '0.15rem' }}
      >
        {upload.fileName} ({upload.rows.length} rows)
      </span>
    </>
  ) : undefined;

  const cardFooter = upload ? (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={resetUpload}
        className={BTN}
        style={S.cancel}
      >
        Cancel
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={confirm}
        data-testid="confirm-canonical-import-btn"
        className={`${BTN} disabled:opacity-50`}
        style={S.confirm}
      >
        Confirm & Import
      </button>
    </>
  ) : undefined;

  return (
    <PhilCardShell
      testId="phil-spreadsheet-upload-card"
      accentHex={workspaceAccent.phil}
      title="Nonprofit Canonical Spreadsheet Intake"
      subtitle={provenanceText}
      subtitleTestId="mapping-provenance-label"
      badge={headerBadge}
      footer={cardFooter}
    >
      {errorMessage && (
        <div role="alert" className="mb-3 rounded-lg px-3 py-2 text-xs" style={S.alert}>
          {errorMessage}
        </div>
      )}
      {!upload && (
        <label
          htmlFor="phil-spreadsheet-file-input"
          className="block cursor-pointer rounded-lg px-4 py-5 text-center text-xs"
          style={S.drop}
        >
          Select a CSV, TSV, ODS, or Excel (.xlsx, .xls) export from any CRM, accounting, grants, or
          casework tool
          <input
            id="phil-spreadsheet-file-input"
            data-testid="spreadsheet-file-input"
            type="file"
            accept={PHIL_SPREADSHEET_ACCEPT}
            disabled={disabled}
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
      )}
      {upload && (
        <div className="flex-col gap-3">
          {upload.isMultiSheetWorkbook && sheets && sheets.length > 1 && (
            <div
              role="tablist"
              aria-label="Workbook sheets"
              data-testid="workbook-sheet-tablist"
              className="flex gap-xs overflow-x-auto"
              style={{ paddingBottom: '0.25rem' }}
            >
              {sheets.map((s) => (
                <button
                  key={s.sheetName}
                  type="button"
                  role="tab"
                  aria-selected={s.sheetName === activeSheet?.sheetName}
                  disabled={disabled}
                  onClick={() => commit(selectWorksheetState(upload, s))}
                  style={{
                    ...pillTabStyle(s.sheetName === activeSheet?.sheetName),
                    padding: '0.25rem 0.65rem',
                  }}
                  className="whitespace-nowrap rounded-full border text-xs"
                >
                  {s.sheetName} ({s.rowCount} rows)
                </button>
              ))}
            </div>
          )}
          {activeSheet && activeSheet.detectedTables.length > 1 && (
            <div
              role="tablist"
              aria-label="Detected tables in sheet"
              data-testid="sheet-subtable-tablist"
              className="flex flex-wrap items-center gap-xs rounded-lg p-2"
              style={S.sub}
            >
              <span
                className="text-xs font-medium"
                style={{ color: MUTED, marginRight: '0.25rem' }}
              >
                Stacked tables in {activeSheet.sheetName}:
              </span>
              {activeSheet.detectedTables.map((t) => (
                <button
                  key={t.tableId}
                  type="button"
                  role="tab"
                  aria-selected={t.tableId === activeTable?.tableId}
                  disabled={disabled}
                  onClick={() => commit(selectSubTableState(upload, activeSheet.sheetName, t))}
                  style={{
                    ...pillTabStyle(t.tableId === activeTable?.tableId),
                    padding: '0.15rem 0.5rem',
                  }}
                  className="whitespace-nowrap rounded-md border text-xs"
                >
                  {t.title} ({t.rowCount} rows)
                </button>
              ))}
            </div>
          )}
          {previewPlan?.sensitiveMapped && previewPlan.sensitiveMapped.length > 0 && (
            <div
              role="status"
              data-testid="sensitive-mapping-warning"
              className="rounded-lg px-sm py-2 text-xs"
              style={S.warn}
            >
              Sensitive columns mapped:{' '}
              {previewPlan.sensitiveMapped
                .map((s) => `${s.header} -> ${s.object}.${s.field}`)
                .join(', ')}
              . Verify that your organization intends to store these fields.
            </div>
          )}
          {editableMappings.length > 0 && (
            <div>
              <p className="mb-xs text-xs font-medium" style={{ color: INK }}>
                Mapped Canonical Fields (editable before import)
              </p>
              <div className="flex-col gap-xs">
                {editableMappings.map((m, idx) => (
                  <div key={`${m.object}.${m.field}`} className={ROW_CLS} style={S.row}>
                    <span className="font-mono" style={{ color: INK }}>
                      {`${m.object}.${m.field}`}
                    </span>
                    <input
                      aria-label={`Source column for ${m.object}.${m.field}`}
                      value={m.sourceHeader}
                      disabled={disabled}
                      onChange={(e) => setMapCol(idx, e.target.value)}
                      className="rounded px-sm text-xs"
                      style={{ ...S.input, paddingTop: '0.15rem', paddingBottom: '0.15rem' }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
          {previewPlan && previewPlan.unmappedHeaders.length > 0 && (
            <div
              data-testid="unmapped-columns-notice"
              className="rounded-md px-3 py-2 text-xs"
              style={S.sub}
            >
              Unmapped columns (values omitted from storage):{' '}
              {previewPlan.unmappedHeaders.join(', ')}
            </div>
          )}
          {sampleRows.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-medium" style={{ color: INK }}>
                Dry-run sample preview ({sampleRows.length} rows)
              </p>
              <div className="overflow-x-auto rounded" style={S.row}>
                <table className="min-w-full text-left text-xs">
                  <thead style={{ background: BG, borderBottom: BD }}>
                    <tr>
                      {upload.headers.slice(0, 5).map((h) => (
                        <th key={h} className="px-2 py-1 font-medium" style={{ color: INK }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sampleRows.map((row, idx) => (
                      <tr key={idx} style={{ borderTop: idx > 0 ? BD : 'none' }}>
                        {upload.headers.slice(0, 5).map((h) => (
                          <td key={h} className="px-2 py-1" style={{ color: MUTED }}>
                            {String(row[h] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </PhilCardShell>
  );
};
