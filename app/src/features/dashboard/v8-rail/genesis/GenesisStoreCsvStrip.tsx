import { useRef, useState, type ChangeEvent } from 'react';
import { FileSpreadsheet, Plus, Sparkles, Upload } from 'lucide-react';
import { inferCsvStore, type CsvStoreInference } from '@api';
import * as philMod from '@features/phil';
import { inferWorkspaceVisualIdentity } from '@lib/workspaceVisualIdentity';
import v8Styles from '../v8Rail.module.css';
import hatStyles from '../stakeholderHat.module.css';
import type { GenesisCreateInput } from './genesisTypes';

/** Preview chip limit in the strip; "Map columns with Phil" opens the full column list. */
const CSV_COLUMN_PREVIEW_CAP = 8;

export interface GenesisStoreCsvStripProps {
  orgName?: string | null;
  orgMission?: string | null;
  orgCategory?: string | null;
  onCreateGenesis: (input: GenesisCreateInput) => void;
}

function readCsvFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not read CSV file.'));
    reader.readAsText(file);
  });
}

function defaultWorkspaceNameFromFile(fileName: string): string {
  const stem = fileName.replace(/\.csv$/i, '').trim();
  const words = stem.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!words) return 'Imported Store';
  return words
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ')
    .slice(0, 60);
}

export function GenesisStoreCsvStrip({
  orgName,
  orgMission,
  orgCategory,
  onCreateGenesis,
}: GenesisStoreCsvStripProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csvText, setCsvText] = useState<string>('');
  const [workspaceName, setWorkspaceName] = useState<string>('');
  const [inference, setInference] = useState<CsvStoreInference | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    try {
      const rawText = await readCsvFileText(picked);
      const parsed = inferCsvStore(rawText);
      if (parsed.columns.length === 0) {
        setErrorMsg('That CSV has no readable header columns.');
        setInference(null);
        return;
      }
      setErrorMsg(null);
      setFileName(picked.name);
      setCsvText(rawText);
      setWorkspaceName(defaultWorkspaceNameFromFile(picked.name));
      setInference(parsed);
    } catch {
      setErrorMsg('Could not read that CSV file.');
      setInference(null);
    }
  };

  const handleOpenPhilMapper = () => {
    if (!fileName || !inference) return;
    if ('openPhilCsvMapper' in philMod && typeof philMod.openPhilCsvMapper === 'function') {
      philMod.openPhilCsvMapper({
        fileName,
        csvText,
        rowCount: inference.rows.length,
      });
    }
  };

  const handleCreateFromCsv = () => {
    const trimmed = workspaceName.trim();
    if (!trimmed || !fileName || !inference) return;
    const identity = inferWorkspaceVisualIdentity({
      name: trimmed,
      orgName,
      orgMission,
      orgCategory,
    });
    onCreateGenesis({
      name: trimmed,
      iconId: identity.iconId,
      colorId: identity.colorId,
      csvStore: {
        fileName,
        csvText,
        columns: inference.columns,
        rowCount: inference.rows.length,
      },
    });
  };

  return (
    <div className={hatStyles.csvStrip} data-testid="genesis-store-csv-strip">
      <div className={hatStyles.csvRow}>
        <div className={hatStyles.csvLead}>
          <FileSpreadsheet size={16} aria-hidden="true" />
          <div>
            <div className={hatStyles.csvTitle}>Import a CSV into a Store workspace</div>
            <div className={hatStyles.csvSub}>
              {inference && fileName
                ? `${fileName}: ${inference.rows.length} rows across ${inference.columns.length} columns`
                : 'Upload a spreadsheet to infer column types or map fields with Phil.'}
            </div>
          </div>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className={hatStyles.hiddenInput}
          aria-label="Upload CSV for Store workspace"
          data-testid="genesis-store-csv-input"
          onChange={(e) => void handleFileChange(e)}
        />
        <button
          type="button"
          className={v8Styles.btnSm}
          data-testid="genesis-store-csv-upload-btn"
          onClick={() => inputRef.current?.click()}
        >
          <Upload size={13} aria-hidden="true" />
          <span>{fileName ? 'Replace CSV' : 'Upload CSV'}</span>
        </button>
      </div>

      {errorMsg ? (
        <p role="alert" className={hatStyles.csvSub} data-testid="genesis-store-csv-error">
          {errorMsg}
        </p>
      ) : null}

      {inference && fileName ? (
        <>
          <div className={hatStyles.csvColumns} data-testid="genesis-store-csv-columns">
            {inference.columns.slice(0, CSV_COLUMN_PREVIEW_CAP).map((col) => (
              <span key={col.key} className={hatStyles.csvColChip}>
                {col.label} ({col.type})
              </span>
            ))}
            {inference.columns.length > CSV_COLUMN_PREVIEW_CAP ? (
              <span className={hatStyles.csvColChip}>
                +{inference.columns.length - CSV_COLUMN_PREVIEW_CAP} more
              </span>
            ) : null}
          </div>
          <div className={hatStyles.csvRow}>
            <input
              type="text"
              value={workspaceName}
              aria-label="CSV workspace name"
              className={hatStyles.csvNameInput}
              data-testid="genesis-store-csv-name"
              onChange={(e) => setWorkspaceName(e.target.value)}
            />
            <div className={hatStyles.csvActions}>
              <button
                type="button"
                className={v8Styles.btnSm}
                data-testid="genesis-store-open-phil-mapper"
                onClick={handleOpenPhilMapper}
              >
                <Sparkles size={13} aria-hidden="true" />
                <span>Map columns with Phil</span>
              </button>
              <button
                type="button"
                className={`${v8Styles.btnSm} ${v8Styles.btnAccent}`}
                disabled={!workspaceName.trim()}
                data-testid="genesis-store-create-csv"
                onClick={handleCreateFromCsv}
              >
                <Plus size={14} aria-hidden="true" />
                <span>Create from CSV</span>
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
