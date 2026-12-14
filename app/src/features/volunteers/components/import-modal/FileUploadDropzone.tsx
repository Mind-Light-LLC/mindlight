import { ChangeEvent, RefObject } from 'react';
import { Loader2, Upload } from 'lucide-react';

interface FileUploadDropzoneProps {
  fileInputRef: RefObject<HTMLInputElement>;
  onFileSelect: (event: ChangeEvent<HTMLInputElement>) => void;
  parsing: boolean;
}

export function FileUploadDropzone({
  fileInputRef,
  onFileSelect,
  parsing,
}: FileUploadDropzoneProps) {
  return (
    <div
      role="button"
      tabIndex={parsing ? -1 : 0}
      aria-disabled={parsing}
      onClick={() => {
        if (!parsing) fileInputRef.current?.click();
      }}
      onKeyDown={(event) => {
        if (!parsing && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          fileInputRef.current?.click();
        }
      }}
      style={{
        border: '2px dashed var(--ml-color-border-subtle, #e2e2e2)',
        borderRadius: '16px',
        padding: '3rem 2rem',
        textAlign: 'center',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        background: 'var(--ml-glass-surface-bg, #fcfcfc)',
      }}
      onMouseEnter={(event) => {
        event.currentTarget.style.borderColor = 'var(--ml-accent-volunteers, #7c3aed)';
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.borderColor = 'var(--ml-color-border-subtle, #e2e2e2)';
      }}
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={onFileSelect}
        accept=".csv,.xlsx,.xls"
        style={{ display: 'none' }}
      />
      {parsing ? (
        <div
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}
        >
          <Loader2 size={32} color="var(--ml-accent-volunteers, #7c3aed)" className="spin" />
          <span style={{ fontSize: '0.9rem', fontWeight: '600' }}>Analyzing File...</span>
        </div>
      ) : (
        <div
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}
        >
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'rgba(124,58,237,0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Upload size={28} color="var(--ml-accent-volunteers, #7c3aed)" />
          </div>
          <div>
            <div
              style={{
                fontWeight: '700',
                fontSize: '1rem',
                color: 'var(--ml-color-text-primary, #000)',
              }}
            >
              Drop CSV or XLSX file here
            </div>
            <div style={{ fontSize: '0.8rem', color: '#888', marginTop: '0.25rem' }}>
              Supports .csv, .xlsx, and .xls formats
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
