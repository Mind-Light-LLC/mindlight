import { ArrowRight, FileText, Loader2 } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { CsvRow, DataSource, GoogleSheetFile, GoogleSheetsIcon, VOLUNTEER_FIELDS } from './shared';
import { ModalError } from './ModalError';

interface FieldMappingStepProps {
  data: CsvRow[];
  dataSource: DataSource;
  error: string | null;
  file: File | null;
  headers: string[];
  importing: boolean;
  mapping: Record<string, string>;
  onImport: () => void;
  onMappingChange: (key: string, value: string) => void;
  onReset: () => void;
  selectedSheet: GoogleSheetFile | null;
}

export function FieldMappingStep({
  data,
  dataSource,
  error,
  file,
  headers,
  importing,
  mapping,
  onImport,
  onMappingChange,
  onReset,
  selectedSheet,
}: FieldMappingStepProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <ImportSourceSummary
        dataSource={dataSource}
        file={file}
        rowCount={data.length}
        selectedSheet={selectedSheet}
        onReset={onReset}
      />
      <ColumnMapper headers={headers} mapping={mapping} onMappingChange={onMappingChange} />
      <ImportPreview data={data} mapping={mapping} />
      {error && <ModalError message={error} />}
      <ImportButton
        count={data.length}
        importing={importing}
        onImport={onImport}
        ready={Boolean(mapping.first_name)}
      />
    </div>
  );
}

interface ImportSourceSummaryProps {
  dataSource: DataSource;
  file: File | null;
  rowCount: number;
  selectedSheet: GoogleSheetFile | null;
  onReset: () => void;
}

function ImportSourceSummary({
  dataSource,
  file,
  rowCount,
  selectedSheet,
  onReset,
}: ImportSourceSummaryProps) {
  return (
    <div
      style={{
        padding: '1rem',
        background: 'var(--ml-glass-surface-bg, #f8f8f8)',
        borderRadius: '12px',
        border: '1px solid var(--ml-color-border-subtle, #eee)',
      }}
    >
      <div
        style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}
      >
        {dataSource === 'google_sheets' ? (
          <GoogleSheetsIcon />
        ) : (
          <FileText size={18} color="var(--ml-accent-volunteers, #7c3aed)" />
        )}
        <span style={{ fontWeight: '700', fontSize: '0.9rem' }}>
          {dataSource === 'google_sheets' ? selectedSheet?.name : file?.name}
        </span>
        <span style={{ fontSize: '0.75rem', color: '#888' }}>({rowCount} rows detected)</span>
      </div>
      <button
        onClick={onReset}
        style={{
          fontSize: '0.7rem',
          color: 'var(--ml-accent-volunteers, #7c3aed)',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          fontWeight: '700',
          padding: 0,
        }}
      >
        {dataSource === 'google_sheets' ? 'CHANGE SHEET' : 'CHANGE FILE'}
      </button>
    </div>
  );
}

interface ColumnMapperProps {
  headers: string[];
  mapping: Record<string, string>;
  onMappingChange: (key: string, value: string) => void;
}

function ColumnMapper({ headers, mapping, onMappingChange }: ColumnMapperProps) {
  return (
    <div>
      <div
        style={{
          fontSize: '0.8rem',
          fontWeight: '800',
          color: 'var(--ml-color-text-primary, #000)',
          marginBottom: '1rem',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}
      >
        Map Your Columns
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.6rem',
          maxHeight: '300px',
          overflowY: 'auto',
        }}
      >
        {VOLUNTEER_FIELDS.map((field) => (
          <div
            key={field.key}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
            }}
          >
            <span
              style={{
                fontSize: '0.85rem',
                color: 'var(--ml-color-text-muted, #555)',
                fontWeight: '600',
                minWidth: '100px',
              }}
            >
              {field.label} {field.required && <span style={{ color: '#ef4444' }}>*</span>}
            </span>
            <CustomSelect
              value={mapping[field.key] || ''}
              onChange={(event) => onMappingChange(field.key, event.target.value)}
              style={{
                flex: 1,
                maxWidth: '220px',
              }}
            >
              <option value="">- Ignore -</option>
              {headers.map((header) => (
                <option key={header} value={header}>
                  {header}
                </option>
              ))}
            </CustomSelect>
          </div>
        ))}
      </div>
    </div>
  );
}

interface ImportPreviewProps {
  data: CsvRow[];
  mapping: Record<string, string>;
}

function ImportPreview({ data, mapping }: ImportPreviewProps) {
  return (
    <div
      style={{
        background: 'var(--ml-glass-surface-bg, #f8f8f6)',
        borderRadius: '8px',
        padding: '1rem',
        fontSize: '0.75rem',
        color: '#888',
      }}
    >
      <strong style={{ color: 'var(--ml-color-text-primary, #333)' }}>
        Preview (first 3 rows):
      </strong>
      <div
        style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}
      >
        {data.slice(0, 3).map((row, index) => (
          <div key={index} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {mapping.first_name && (
              <span>
                <strong>Name:</strong> {row[mapping.first_name]}
              </span>
            )}
            {mapping.email && (
              <span>
                | <strong>Email:</strong> {row[mapping.email]}
              </span>
            )}
            {mapping.phone && (
              <span>
                | <strong>Phone:</strong> {row[mapping.phone]}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

interface ImportButtonProps {
  count: number;
  importing: boolean;
  onImport: () => void;
  ready: boolean;
}

function ImportButton({ count, importing, onImport, ready }: ImportButtonProps) {
  return (
    <button
      onClick={onImport}
      disabled={importing || !ready}
      style={{
        marginTop: '0.5rem',
        padding: '1rem',
        background:
          importing || !ready
            ? 'var(--ml-color-border-subtle, #eee)'
            : 'var(--ml-accent-volunteers, #7c3aed)',
        color: importing || !ready ? 'var(--ml-color-text-muted, #aaa)' : '#fff',
        border: 'none',
        borderRadius: '12px',
        fontWeight: '800',
        fontSize: '0.9rem',
        cursor: importing || !ready ? 'not-allowed' : 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.75rem',
        boxShadow: '0 4px 12px rgba(124,58,237,0.2)',
      }}
    >
      {importing ? (
        <>
          <Loader2 size={20} className="spin" /> IMPORTING VOLUNTEERS...
        </>
      ) : (
        <>
          IMPORT {count} VOLUNTEERS <ArrowRight size={20} />
        </>
      )}
    </button>
  );
}
