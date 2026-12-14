import React from 'react';
import { Globe, Upload, Loader2, CheckCircle, FileText, Link2, AlertCircle } from 'lucide-react';
import { neutralGlass } from '@styles/accentGlass';

type NonprofitMinimal = { id?: string | null };

interface AddGrantModalBodyProps {
  error: string | null;
  importUrl: string;
  setImportUrl: (value: string) => void;
  importing: boolean;
  importSuccess: boolean;
  handleImportFromUrl: () => void;
  nonprofit?: NonprofitMinimal | null;
  dragOver: boolean;
  setDragOver: (value: boolean) => void;
  handleDrop: (e: React.DragEvent) => void;
  handlePdfPick: (file: File | null | undefined) => void;
}

export const AddGrantModalBody = ({
  error,
  importUrl,
  setImportUrl,
  importing,
  importSuccess,
  handleImportFromUrl,
  nonprofit,
  dragOver,
  setDragOver,
  handleDrop,
  handlePdfPick,
}: AddGrantModalBodyProps) => (
  /* Body */
  <div style={{ padding: '2rem' }}>
    {error && (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.85rem 1rem',
          background: 'rgba(231, 76, 60, 0.08)',
          border: '1px solid rgba(231, 76, 60, 0.15)',
          borderRadius: '12px',
          color: 'var(--ml-color-text-primary, #E74C3C)',
          fontSize: '0.85rem',
          marginBottom: '1.5rem',
        }}
      >
        <AlertCircle size={16} />
        {error}
      </div>
    )}

    {/* ─── OPTION 1: Paste a Link ─── */}
    <div style={{ marginBottom: '1.75rem' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          marginBottom: '0.75rem',
          fontSize: '0.82rem',
          fontWeight: '700',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
        }}
      >
        <Link2 size={16} color="#9B59B6" />
        Save a grant link
      </div>
      <p style={{ fontSize: '0.78rem', color: '#888', margin: '0 0 0.75rem' }}>
        Keeps the link in your pipeline so you can come back to it. To pull out the deadline, award
        size, and eligibility, upload the NOFO below.
      </p>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <Globe
            size={16}
            style={{
              position: 'absolute',
              left: '0.9rem',
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#888',
            }}
          />
          <input
            type="url"
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            placeholder="https://grants.gov/opportunity/..."
            disabled={importing || importSuccess}
            style={{
              ...neutralGlass(),
              width: '100%',
              padding: '0.85rem 0.9rem 0.85rem 2.5rem',
              border: '2px solid rgba(0,0,0,0.06)',
              borderRadius: '12px',
              fontSize: '0.9rem',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              outline: 'none',
              fontFamily: 'inherit',
              transition: 'border-color 0.15s ease',
            }}
            onFocus={(e) => {
              e.target.style.borderColor = '#9B59B6';
            }}
            onBlur={(e) => {
              e.target.style.borderColor = 'rgba(0,0,0,0.06)';
            }}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleImportFromUrl())}
          />
        </div>
        <button
          type="button"
          onClick={handleImportFromUrl}
          disabled={importing || !importUrl.trim() || importSuccess}
          style={{
            padding: '0.85rem 1.25rem',
            background: importSuccess
              ? 'rgba(34, 197, 94, 0.1)'
              : importing
                ? 'rgba(212, 175, 55, 0.08)'
                : '#9B59B6',
            border: importSuccess || importing ? '1.5px solid' : 'none',
            borderColor: importSuccess
              ? 'rgba(34, 197, 94, 0.3)'
              : importing
                ? 'rgba(212, 175, 55, 0.2)'
                : 'transparent',
            borderRadius: '12px',
            color: importSuccess ? '#22c55e' : importing ? '#9B59B6' : '#fff',
            fontSize: '0.85rem',
            fontWeight: '700',
            cursor: importing || !importUrl.trim() || importSuccess ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            whiteSpace: 'nowrap',
            opacity: !importUrl.trim() ? 0.5 : 1,
            transition: 'all 0.2s ease',
          }}
        >
          {importSuccess ? (
            <>
              <CheckCircle size={16} /> Saved
            </>
          ) : importing ? (
            <>
              <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> Saving...
            </>
          ) : (
            <>
              <Link2 size={16} /> Save link
            </>
          )}
        </button>
      </div>
    </div>

    {/* ─── Divider ─── */}
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
        marginBottom: '1.75rem',
      }}
    >
      <div style={{ flex: 1, height: '1px', background: 'rgba(0,0,0,0.06)' }} />
      <span
        style={{
          fontSize: '0.72rem',
          color: 'var(--ml-color-text-muted, #bbb)',
          fontWeight: '600',
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
        }}
      >
        or
      </span>
      <div style={{ flex: 1, height: '1px', background: 'rgba(0,0,0,0.06)' }} />
    </div>

    {/* ─── OPTION 2: Upload NOFO PDF ─── */}
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          marginBottom: '0.75rem',
          fontSize: '0.82rem',
          fontWeight: '700',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
        }}
      >
        <FileText size={16} color="#9B59B6" />
        Upload a NOFO
      </div>
      <div
        data-testid="grant-nofo-dropzone"
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => {
          if (!nonprofit?.id) return;
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '.pdf';
          input.onchange = (e) => handlePdfPick((e.target as HTMLInputElement).files?.[0]);
          input.click();
        }}
        style={{
          padding: '2rem',
          border: `2px dashed ${dragOver ? '#9B59B6' : 'rgba(0,0,0,0.1)'}`,
          borderRadius: '16px',
          background: dragOver ? 'rgba(212, 175, 55, 0.04)' : 'rgba(0,0,0,0.01)',
          textAlign: 'center',
          cursor: nonprofit?.id ? 'pointer' : 'not-allowed',
          opacity: nonprofit?.id ? 1 : 0.55,
          transition: 'all 0.2s ease',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <Upload size={28} color="#888" />
          <div
            style={{
              fontSize: '0.9rem',
              fontWeight: '600',
              color: 'var(--ml-color-text-muted, #666)',
            }}
          >
            Drop a NOFO PDF here or{' '}
            <span style={{ color: 'var(--ml-color-text-primary, #9B59B6)', fontWeight: '700' }}>
              browse
            </span>
          </div>
          <div
            style={{
              fontSize: '0.72rem',
              color: 'var(--ml-color-text-muted, #aaa)',
              maxWidth: 360,
            }}
          >
            PDF only · Opens guided intake — eligibility & dates, prompts from the document, then
            the grant workspace with Phil-assisted writing.
          </div>
          {!nonprofit?.id ? (
            <div
              style={{
                fontSize: '0.72rem',
                color: 'var(--ml-color-text-muted, #94a3b8)',
              }}
            >
              Choose an organization in grants first.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  </div>
);
