/**
 * Inline Workspace Files browser inside the Side Portal pane (zero pop-up modal).
 * Lets staff browse org files, insert images into an active report, set an org
 * letterhead logo, or match the brand style of any past PDF/DOCX report.
 * No em dashes.
 */
import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, FileText, Image as ImageIcon, Palette, Search } from 'lucide-react';
import { downloadLibraryFile, formatLibraryDate, useFilesLibrary } from '@features/files';
import type { LibraryItem } from '@api';
import { sidePortalStyles } from './sidePortalStyles';

type FilesCategory = 'all' | 'reports' | 'media' | 'finance' | 'grants';

const FILE_FILTERS: ReadonlyArray<{ key: FilesCategory; label: string }> = [
  { key: 'all', label: 'All Files' },
  { key: 'reports', label: 'Past Reports' },
  { key: 'media', label: 'Photos & Logos' },
  { key: 'finance', label: 'Finance' },
  { key: 'grants', label: 'Grants' },
];

export interface SidePortalFilesViewProps {
  nonprofitId: string;
  onBack: () => void;
  onMatchReportStyle?: (item: LibraryItem) => void;
  onInsertImage?: (item: LibraryItem) => void;
  onSetOrgLogo?: (item: LibraryItem) => void;
}

function isImageItem(item: LibraryItem): boolean {
  const mime = (item.mimeType || '').toLowerCase();
  const name = (item.title || '').toLowerCase();
  return (
    mime.startsWith('image/') ||
    name.endsWith('.png') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.webp') ||
    name.endsWith('.svg')
  );
}

function isMatchableReport(item: LibraryItem): boolean {
  const mime = (item.mimeType || '').toLowerCase();
  const name = (item.title || '').toLowerCase();
  return (
    mime.includes('pdf') ||
    mime.includes('word') ||
    name.endsWith('.pdf') ||
    name.endsWith('.docx') ||
    name.endsWith('.doc')
  );
}

export function SidePortalFilesView({
  nonprofitId,
  onBack,
  onMatchReportStyle,
  onInsertImage,
  onSetOrgLogo,
}: SidePortalFilesViewProps) {
  const { grouped, loading, error } = useFilesLibrary(nonprofitId, true);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FilesCategory>('all');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const items = useMemo<LibraryItem[]>(() => {
    if (!grouped) return [];
    const filed = grouped.disciplines.flatMap((d) => d.folders.flatMap((f) => f.items));
    return [...filed, ...grouped.unfiled];
  }, [grouped]);

  const visibleItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const base = needle
      ? items.filter(
          (item) =>
            (item.title || '').toLowerCase().includes(needle) ||
            (item.discipline || '').toLowerCase().includes(needle),
        )
      : items;
    if (category === 'all') return base;
    return base.filter((item) => {
      if (category === 'media') return isImageItem(item);
      if (category === 'reports') return isMatchableReport(item);
      if (category === 'finance') return item.discipline === 'finances';
      if (category === 'grants') return item.discipline === 'development';
      return true;
    });
  }, [items, query, category]);

  const handleOpenItem = (item: LibraryItem) => {
    if (item.url) {
      window.open(item.url, '_blank', 'noopener,noreferrer');
      return;
    }
    downloadLibraryFile(item);
  };

  return (
    <div
      data-testid="side-portal-files-view"
      style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px' }}
    >
      <div
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
      >
        <button
          type="button"
          data-testid="side-portal-files-back"
          onClick={onBack}
          style={backBtnStyle}
        >
          <ArrowLeft size={13} aria-hidden="true" />
          <span>Catalog</span>
        </button>
        <span
          style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--ml-color-text-primary)' }}
        >
          Workspace Files
        </span>
      </div>

      <div style={sidePortalStyles.omniForm}>
        <Search size={14} aria-hidden="true" style={{ color: 'var(--ml-color-text-muted)' }} />
        <input
          type="text"
          style={sidePortalStyles.omniInput}
          aria-label="Search workspace files"
          placeholder="Search PDFs, logos, photos, spreadsheets..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        {FILE_FILTERS.map((f) => {
          const active = f.key === category;
          return (
            <button
              key={f.key}
              type="button"
              data-testid={`side-portal-files-filter-${f.key}`}
              onClick={() => setCategory(f.key)}
              style={filterPillStyle(active)}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {statusMessage ? (
        <div role="status" style={{ fontSize: '11.5px', color: 'var(--ml-color-text-muted)' }}>
          {statusMessage}
        </div>
      ) : null}

      {loading ? (
        <div
          style={{
            ...sidePortalStyles.wellBox,
            fontSize: '12px',
            color: 'var(--ml-color-text-muted)',
          }}
        >
          Loading workspace files...
        </div>
      ) : error ? (
        <div
          role="alert"
          style={{
            ...sidePortalStyles.wellBox,
            fontSize: '12px',
            color: 'var(--ml-color-danger-ink)',
          }}
        >
          {error}
        </div>
      ) : visibleItems.length === 0 ? (
        <div
          style={{
            ...sidePortalStyles.wellBox,
            fontSize: '12px',
            color: 'var(--ml-color-text-muted)',
          }}
        >
          No matching workspace files found.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
          {visibleItems.map((item) => {
            const img = isImageItem(item);
            const matchable = isMatchableReport(item);
            return (
              <div key={item.id} style={fileRowStyle}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '9px',
                    minWidth: 0,
                    flex: 1,
                  }}
                >
                  <span style={thumbBoxStyle}>
                    {img ? (
                      <ImageIcon size={14} aria-hidden="true" />
                    ) : (
                      <FileText size={14} aria-hidden="true" />
                    )}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        color: 'var(--ml-color-text-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.title}
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--ml-color-text-muted)' }}>
                      {item.discipline || 'general'} · {formatLibraryDate(item.createdAt)}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                  {matchable && onMatchReportStyle ? (
                    <button
                      type="button"
                      onClick={() => {
                        onMatchReportStyle(item);
                        setStatusMessage(`Matched style from ${item.title}.`);
                      }}
                      style={actionChipStyle(true)}
                    >
                      <Palette size={11} aria-hidden="true" />
                      <span>Match style</span>
                    </button>
                  ) : null}
                  {img && onSetOrgLogo ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSetOrgLogo(item);
                        setStatusMessage(`Set ${item.title} as letterhead logo.`);
                      }}
                      style={actionChipStyle(true)}
                    >
                      Logo
                    </button>
                  ) : null}
                  {img && onInsertImage ? (
                    <button
                      type="button"
                      onClick={() => {
                        onInsertImage(item);
                        setStatusMessage(`Inserted ${item.title} into report.`);
                      }}
                      style={actionChipStyle(false)}
                    >
                      Insert
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handleOpenItem(item)}
                    style={actionChipStyle(false)}
                    title={`Open ${item.title}`}
                  >
                    <Download size={11} aria-hidden="true" />
                    <span>Open</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const backBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '5px',
  padding: '4px 10px',
  borderRadius: '999px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-surface)',
  color: 'var(--ml-color-text-primary)',
  fontSize: '11.5px',
  fontWeight: 600,
  cursor: 'pointer',
};

const filterPillStyle = (active: boolean): React.CSSProperties => ({
  padding: '4px 10px',
  borderRadius: '999px',
  border: active
    ? '1px solid var(--ml-color-text-primary)'
    : '1px solid var(--ml-color-border-subtle)',
  background: active ? 'var(--ml-color-text-primary)' : 'var(--ml-color-bg-elevated)',
  color: active ? 'var(--ml-color-bg-elevated)' : 'var(--ml-color-text-muted)',
  fontSize: '11px',
  fontWeight: 600,
  cursor: 'pointer',
});

const fileRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '8px',
  padding: '9px 11px',
  borderRadius: '11px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-surface)',
};

const thumbBoxStyle: React.CSSProperties = {
  width: '28px',
  height: '28px',
  borderRadius: '7px',
  background: 'var(--ml-color-bg-elevated)',
  border: '1px solid var(--ml-color-border-subtle)',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'var(--ml-color-text-muted)',
  flexShrink: 0,
};

const actionChipStyle = (accent: boolean): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  padding: '3px 8px',
  borderRadius: '999px',
  border: accent
    ? '1px solid var(--ml-color-accent-gold)'
    : '1px solid var(--ml-color-border-subtle)',
  background: accent
    ? 'color-mix(in srgb, var(--ml-color-accent-gold) 12%, transparent)'
    : 'var(--ml-color-bg-elevated)',
  color: 'var(--ml-color-text-primary)',
  fontSize: '10.5px',
  fontWeight: 600,
  cursor: 'pointer',
});
