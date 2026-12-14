import React from 'react';
import { Upload, Loader2 } from 'lucide-react';
import { trackEvent } from '@lib/monitoring';

export const DONOR_SHEET_ACCEPT =
  '.csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

interface CsvDropzoneProps {
  parsing: boolean;
  fileInputRef: React.RefObject<HTMLInputElement>;
  onBrowse: () => void;
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onFileDrop?: (file: File) => void;
}

export const CsvDropzone = ({
  parsing,
  fileInputRef,
  onBrowse,
  onFileSelect,
  onFileDrop,
}: CsvDropzoneProps) => (
  <div
    data-ph-safe=""
    data-ml-action="csv.dropzone_browse"
    onClick={onBrowse}
    onDragOver={(e) => e.preventDefault()}
    onDrop={(e) => {
      e.preventDefault();
      const dropped = e.dataTransfer.files?.[0];
      if (dropped && onFileDrop) {
        trackEvent('csv_import_started', {
          source: 'donor_dropzone',
          method: 'drop',
          file_size_bytes: dropped.size,
        });
        onFileDrop(dropped);
      }
    }}
    style={{
      border: '2px dashed #e2e2e2',
      borderRadius: '16px',
      padding: '3rem 2rem',
      textAlign: 'center',
      cursor: 'pointer',
      transition: 'all 0.2s ease',
      background: '#fcfcfc',
    }}
    onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#D4AF37')}
    onMouseLeave={(e) => (e.currentTarget.style.borderColor = '#e2e2e2')}
  >
    <input
      type="file"
      ref={fileInputRef}
      onChange={(e) => {
        const picked = e.target.files?.[0];
        if (picked) {
          trackEvent('csv_import_started', {
            source: 'donor_dropzone',
            method: 'file_select',
            file_size_bytes: picked.size,
          });
        }
        onFileSelect(e);
      }}
      accept={DONOR_SHEET_ACCEPT}
      style={{ display: 'none' }}
    />
    {parsing ? (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <Loader2 size={32} color="#D4AF37" className="spin" />
        <span style={{ fontSize: '0.9rem', fontWeight: '600' }}>Analyzing File...</span>
      </div>
    ) : (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'rgba(212,175,55,0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Upload size={28} color="#D4AF37" />
        </div>
        <div>
          <div style={{ fontWeight: '700', fontSize: '1rem', color: '#000' }}>
            Drop CSV file here
          </div>
          <div style={{ fontSize: '0.8rem', color: '#888', marginTop: '0.25rem' }}>
            or click to browse from computer
          </div>
        </div>
      </div>
    )}
  </div>
);
