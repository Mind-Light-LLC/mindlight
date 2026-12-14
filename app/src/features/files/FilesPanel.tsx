import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FolderOpen, Moon, RefreshCw, Sun, Upload } from 'lucide-react';

import Modal from '@components/ui/Modal';
import { GlassPanel } from '@components/ui/glass';
import { useTheme } from '@contexts/ThemeContext';
import type { LibraryItem } from '@api';
import { FinderRail, FinderList } from './finder/FinderList';
import { FinderInspector } from './finder/FinderInspector';
import { buildRail, groupItems, GROUP_BY_OPTIONS, type GroupBy } from './finder/finderModel';
import { FilesUploadModal } from './components/FilesUploadModal';
import { FilePreviewModal } from './components/FilePreviewModal';
import { GoogleWorkspaceSyncModal } from './components/GoogleWorkspaceSyncModal';
import {
  filesRootStyle,
  groupOptionBtnStyle,
  headerBtnStyle,
  toggleBtnStyle,
  leadStyle,
  mutedStyle,
  scrollStyle,
  searchStyle,
} from './components/filesPanelStyles';
import { useFilesLibrary } from './hooks/useFilesLibrary';
import { useWorkspaceFilesUpload } from './hooks/useWorkspaceFilesUpload';
import { filterLibraryItems } from './utils/filesFormatters';
import { downloadLibraryFile } from './utils/downloadLibraryFile';

export interface FilesPanelProps {
  nonprofit: { id: string; name?: string | null };
  open: boolean;
  onClose: () => void;
}

function useIsNarrow(threshold = 1024): boolean {
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < threshold,
  );
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < threshold);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [threshold]);
  return narrow;
}

export function FilesPanel({ nonprofit, open, onClose }: FilesPanelProps) {
  const { grouped, loading, refresh } = useFilesLibrary(nonprofit.id, open);
  const [search, setSearch] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [googleSyncOpen, setGoogleSyncOpen] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<File[]>([]);
  const [panelDragOver, setPanelDragOver] = useState(false);
  const [previewItem, setPreviewItem] = useState<LibraryItem | null>(null);
  const [groupBy, setGroupBy] = useState<GroupBy>('discipline');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Rail filter: a discipline label, 'unfiled', or null for everything. */
  const [railKey, setRailKey] = useState<string | null>(null);
  const isNarrow = useIsNarrow();

  const { themeMode } = useTheme();
  const [night, setNight] = useState(themeMode === 'dark');
  useEffect(() => {
    if (open) setNight(themeMode === 'dark');
  }, [open, themeMode]);

  const { upload, uploadBatch, uploading, uploadError, clearUploadError } = useWorkspaceFilesUpload(
    nonprofit.id,
    refresh,
  );

  const filtered = useMemo(() => {
    if (!grouped) return null;
    return filterLibraryItems(grouped, search);
  }, [grouped, search]);

  /** One flat list is the Finder's source of truth; grouping is a view over it. */
  const allItems = useMemo<LibraryItem[]>(
    () =>
      filtered
        ? [
            ...filtered.disciplines.flatMap((d) => d.folders.flatMap((f) => f.items)),
            ...filtered.unfiled,
          ]
        : [],
    [filtered],
  );
  const total = allItems.length;
  const rail = useMemo(() => buildRail(allItems), [allItems]);
  const railFiltered = useMemo(() => {
    if (!railKey) return allItems;
    return railKey === 'unfiled'
      ? allItems.filter((i) => !i.discipline)
      : allItems.filter((i) => i.discipline === railKey);
  }, [allItems, railKey]);
  const groups = useMemo(
    () => groupItems(railFiltered, groupBy, new Date()),
    [railFiltered, groupBy],
  );
  const selected = useMemo(
    () => railFiltered.find((i) => i.id === selectedId) ?? null,
    [railFiltered, selectedId],
  );
  const handleDownload = useCallback(async (item: LibraryItem) => {
    try {
      await downloadLibraryFile(item);
    } catch {
      window.dispatchEvent(
        new CustomEvent('show-toast', { detail: { message: 'Download failed.', type: 'error' } }),
      );
    }
  }, []);
  const handlePreview = useCallback((item: LibraryItem) => {
    if (item.previewable) setPreviewItem(item);
  }, []);

  return (
    <>
      <Modal isOpen={open} onClose={onClose} size={isNarrow ? 'full' : '2xl'} aria-label="Files">
        <div {...{ 'data-files-modal': night ? 'dark' : 'light' }} style={filesRootStyle}>
          <Modal.Header
            title="Files"
            subtitle="Everything your team creates or uploads."
            icon={FolderOpen}
            onClose={onClose}
          >
            <button
              type="button"
              onClick={() => setNight((prev) => !prev)}
              title={night ? 'Switch to day view' : 'Switch to night view'}
              aria-label={night ? 'Switch to day view' : 'Switch to night view'}
              aria-pressed={night}
              style={toggleBtnStyle}
            >
              {night ? <Sun size={15} aria-hidden /> : <Moon size={15} aria-hidden />}
            </button>
            <button type="button" onClick={() => setGoogleSyncOpen(true)} style={headerBtnStyle}>
              <RefreshCw size={13} aria-hidden />
              Google Sync
            </button>
            <button
              type="button"
              onClick={() => {
                clearUploadError();
                setUploadOpen(true);
              }}
              style={headerBtnStyle}
            >
              <Upload size={13} aria-hidden />
              Upload
            </button>
          </Modal.Header>

          <div
            data-testid="files-panel"
            onDragOver={(e) => {
              e.preventDefault();
              setPanelDragOver(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                setPanelDragOver(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setPanelDragOver(false);
              const incoming = Array.from(e.dataTransfer?.files ?? []);
              if (!incoming.length) return;
              clearUploadError();
              setDroppedFiles(incoming);
              setUploadOpen(true);
            }}
            style={{
              padding: '0.9rem 1.5rem 1.4rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.9rem',
              flex: 1,
              minHeight: 0,
              outline: panelDragOver ? '2px dashed var(--ml-color-accent-gold, #8b6c2f)' : 'none',
              outlineOffset: '-6px',
            }}
          >
            <p style={leadStyle}>
              Everything your team creates or uploads, organized by discipline. Store marketing
              materials here for donor and export PDF references.
            </p>

            <input
              type="search"
              placeholder="Search files…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={searchStyle}
              aria-label="Search files"
            />

            {/* Group by: the same set, three ways in. */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span
                style={{
                  fontSize: '0.66rem',
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: 'var(--ml-color-text-muted, #6b6a64)',
                }}
              >
                Group by
              </span>
              <div
                role="group"
                aria-label="Group files by"
                style={{
                  display: 'inline-flex',
                  border: '1px solid var(--ml-color-border-strong, rgba(26,26,23,0.14))',
                  borderRadius: 8,
                  overflow: 'hidden',
                }}
              >
                {GROUP_BY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={groupBy === opt.id}
                    onClick={() => setGroupBy(opt.id)}
                    style={groupOptionBtnStyle(groupBy === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={scrollStyle}>
              {loading && !grouped ? (
                <p role="status" style={mutedStyle}>
                  Loading your files.
                </p>
              ) : total === 0 ? (
                <GlassPanel radius="xl" padding="1.1rem" data-testid="files-empty">
                  <p style={{ ...mutedStyle, margin: 0 }}>
                    Nothing here yet. Upload a file, or attach one in Phil. Anything we cannot read
                    lands in Unfiled and says so, rather than being filed on a guess.
                  </p>
                </GlassPanel>
              ) : (
                <div
                  data-testid="finder-shell"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isNarrow ? '1fr' : '16rem 1fr 24rem',
                    border: '1px solid var(--ml-color-border-subtle, rgba(26,26,23,0.08))',
                    borderRadius: 12,
                    overflow: 'hidden',
                    /* Fills the window instead of sitting at its content height. */
                    flex: 1,
                    minHeight: '18rem',
                    background: 'var(--ml-hub-card, #ffffff)',
                  }}
                >
                  {isNarrow ? null : (
                    <FinderRail
                      filed={rail.filed}
                      unfiled={rail.unfiled}
                      activeKey={railKey}
                      onSelect={setRailKey}
                    />
                  )}
                  <FinderList
                    groups={groups}
                    selectedId={selectedId}
                    onSelect={(item) => setSelectedId(item.id)}
                  />
                  {isNarrow && !selected ? null : (
                    <FinderInspector
                      nonprofitId={nonprofit.id}
                      item={selected}
                      onPreview={handlePreview}
                      onDownload={handleDownload}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </Modal>

      <FilesUploadModal
        open={uploadOpen}
        uploading={uploading}
        error={uploadError}
        onClose={() => setUploadOpen(false)}
        onUpload={upload}
        onUploadBatch={uploadBatch}
        initialFiles={droppedFiles}
        onInitialFilesConsumed={() => setDroppedFiles([])}
      />

      <GoogleWorkspaceSyncModal
        isOpen={googleSyncOpen}
        nonprofitId={nonprofit.id}
        onClose={() => setGoogleSyncOpen(false)}
        onRefresh={refresh}
      />

      <FilePreviewModal
        item={previewItem}
        night={night}
        nonprofitId={nonprofit.id}
        onClose={() => setPreviewItem(null)}
        onDownload={handleDownload}
      />
    </>
  );
}
