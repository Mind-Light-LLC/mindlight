/**
 * @module features/files
 *
 * Files: the workspace Library as a centered pop-out window (matching the memory
 * window), a discipline-organized view of everything the org has created or
 * uploaded, with a glass document preview. Import only via this barrel
 * (`@features/files`).
 */
export { FilesPanel, type FilesPanelProps } from './FilesPanel';
export { FilesUploadModal } from './components/FilesUploadModal';
export { FilePreviewModal, type FilePreviewModalProps } from './components/FilePreviewModal';
export {
  GoogleWorkspaceSyncModal,
  type GoogleWorkspaceSyncModalProps,
  type GoogleWorkspaceSyncTab,
} from './components/GoogleWorkspaceSyncModal';
export {
  SyncedKnowledgePreview,
  extractWorkspaceFileId,
  isSyncedGoogleWorkspaceItem,
  type SyncedKnowledgePreviewProps,
} from './components/SyncedKnowledgePreview';
export { useWorkspaceFilesUpload } from './hooks/useWorkspaceFilesUpload';
export { ImageLibraryPicker, type ImageLibraryPickerProps } from './components/ImageLibraryPicker';
export { ImageField, type ImageFieldProps } from './components/ImageField';
export {
  IngestSummaryCard,
  IngestSummaryStack,
  type IngestSummaryCardProps,
} from './components/IngestSummaryCard';
export { useIngestSummaries, MAX_VISIBLE_SUMMARIES } from './hooks/useIngestSummaries';
export { IngestSummaryHost } from './components/IngestSummaryHost';
export { FinderList } from './finder/FinderList';
export { FinderInspector } from './finder/FinderInspector';
export { groupItems, GROUP_BY_OPTIONS, type GroupBy } from './finder/finderModel';
export { useFilesLibrary } from './hooks/useFilesLibrary';
export { filterLibraryItems, formatLibraryDate } from './utils/filesFormatters';
export { downloadLibraryFile } from './utils/downloadLibraryFile';
export {
  PHIL_STAGE_DOCUMENT_EVENT,
  dispatchStageDocumentUpdates,
  type StageDocumentUpdatesDetail,
} from './utils/stageDocumentUpdates';
