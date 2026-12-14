import React, { useState, useEffect, useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Upload, Database, Link2, Loader2, Search } from 'lucide-react';
import { uploadWorkspaceFile, resolveNonprofitAssetUrl, grantsApi } from '@api';
import { validateFile } from '@lib/uploadGuard';
import { useAlertDialog } from '@components/ui/AlertDialog';
import { useToast } from '@components/ui/Toast';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { focusableWithin } from '@components/ui/modal/overlayRuntime';
import {
  CloudLinkTabPane,
  FileRow,
  MAX_CHAT_FILE_SIZE,
  TabButton,
  UploadTabPane,
  parseCloudLink,
} from './fileSelectionModalParts';

/**
 * Attach a file to a team chat message: upload one, or pick from Mission Files.
 *
 * On the Modal contract since 2026-09-02 (D1.1c): portalled to `document.body`
 * (it rendered inside the chat column at z-index 100), layered on the `modal`
 * rung, a labelled `aria-modal` dialog, focus on the first control and
 * restored to the opener on close, Tab kept inside, body scroll locked, Escape
 * closing the topmost overlay only. The scrim and the card stay two siblings
 * inside one fixed layer, as before.
 */
const FileSelectionModal = ({ isOpen, onClose, nonprofitId, onSelect }) => {
  const alertDialog = useAlertDialog();
  // The receipt door (DR-007), handed to the upload guard.
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('upload'); // 'upload' | 'database' | 'link'
  const [dbFiles, setDbFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkName, setLinkName] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const firstControlRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(isOpen, depth);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, onClose, true);
  useLayoutEffect(() => {
    if (!isOpen) return;
    firstControlRef.current = cardRef.current
      ? (focusableWithin(cardRef.current)[0] ?? null)
      : null;
  }, [isOpen]);
  useFocusTrap(isOpen, cardRef, firstControlRef);

  useEffect(() => {
    if (isOpen && activeTab === 'database') {
      fetchDatabaseFiles();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeTab]);

  const fetchDatabaseFiles = async () => {
    if (!nonprofitId) return;
    setLoading(true);
    try {
      // Through the @api barrel. This component used to import the supabase
      // client directly, which only the api layer may do.
      const { data, error } = await grantsApi.listKnowledgeBase(nonprofitId);
      if (error) throw error;
      setDbFiles(data || []);
    } catch (err) {
      console.error('Error fetching files:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate before upload: enforces size and blocks active-content types
    // (SVG/HTML/etc.). validateFile leaves the refusal through the door.
    const validation = validateFile(file, { maxSize: MAX_CHAT_FILE_SIZE, toast });
    if (!validation.valid) {
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      // Through the shared contract, like every other door. This was the ONE
      // surface calling supabase.storage directly, so it skipped the central
      // blocked-active-content check, image recompression and upload metering,
      // and it wrote to `chat-assets/<npId>/` rather than the one path shape.
      // It also minted a PUBLIC url, which stopped resolving the moment
      // nonprofit-assets was made private; reads are signed now.
      const uploaded = await uploadWorkspaceFile({
        nonprofitId,
        file,
        source: 'team_chat',
        // The door knows nothing about what the file is, so it stays unfiled.
      });
      if (uploaded.error || !uploaded.data) {
        throw new Error(uploaded.error?.message ?? 'Upload failed.');
      }
      const signedUrl = await resolveNonprofitAssetUrl(uploaded.data.publicUrl);

      onSelect({
        name: file.name,
        url: signedUrl,
        type: file.type,
        size: file.size,
        source: 'upload',
      });
      onClose();
    } catch (err) {
      console.error('Upload error:', err);
      alertDialog({ title: 'Upload failed', message: err.message, variant: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseCloudLink(linkUrl, linkName);
    if ('error' in parsed) {
      setLinkError(parsed.error);
      toast?.error(parsed.error);
      return;
    }
    setLinkError(null);
    onSelect({
      name: `${parsed.providerLabel}: ${parsed.name}`,
      url: parsed.url,
      type: 'text/uri-list',
      size: 0,
      source: 'cloud_link',
    });
    setLinkUrl('');
    setLinkName('');
    onClose();
  };

  const filteredFiles = dbFiles.filter(
    (file) =>
      file.label?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      file.category?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  if (typeof document === 'undefined') return null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        {isOpen && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: resolvedZIndex,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
            }}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
              data-testid="file-selection-scrim"
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(0,0,0,0.4)',
                backdropFilter: 'blur(4px)',
              }}
            />

            <motion.div
              ref={cardRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              style={{
                width: '100%',
                maxWidth: '500px',
                background: 'var(--ml-color-surface-card, #fff)',
                borderRadius: '24px',
                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
                position: 'relative',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                maxHeight: '80vh',
                outline: 'none',
              }}
            >
              {/* Header */}
              <div
                style={{
                  padding: '1.5rem',
                  borderBottom: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <h3
                    id={titleId}
                    style={{
                      margin: 0,
                      fontSize: '1.25rem',
                      fontWeight: '800',
                      color: 'var(--ml-color-text-primary)',
                    }}
                  >
                    Attach Files
                  </h3>
                  <p
                    style={{
                      margin: '0.25rem 0 0',
                      fontSize: '0.8rem',
                      color: 'var(--ml-color-text-muted, #999)',
                    }}
                  >
                    Upload up to 100 MB, select from Mission Files, or share a Cloud Link
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  style={{
                    background: 'rgba(0,0,0,0.04)',
                    border: 'none',
                    borderRadius: '50%',
                    padding: '0.5rem',
                    cursor: 'pointer',
                    color: 'var(--ml-color-text-muted, #666)',
                  }}
                >
                  <X size={20} />
                </button>
              </div>

              {/* Tabs */}
              <div
                role="tablist"
                aria-label="File source"
                style={{
                  display: 'flex',
                  padding: '0.5rem',
                  background: 'var(--ml-glass-surface-bg)',
                  margin: '1rem',
                  borderRadius: '12px',
                }}
              >
                <TabButton
                  active={activeTab === 'upload'}
                  onClick={() => setActiveTab('upload')}
                  icon={Upload}
                  label="Computer"
                />
                <TabButton
                  active={activeTab === 'database'}
                  onClick={() => setActiveTab('database')}
                  icon={Database}
                  label="Mission Files"
                />
                <TabButton
                  active={activeTab === 'link'}
                  onClick={() => setActiveTab('link')}
                  icon={Link2}
                  label="Cloud Link"
                />
              </div>

              {/* Content Area */}
              <div style={{ padding: '0 1.5rem 1.5rem', flex: 1, overflowY: 'auto' }}>
                {activeTab === 'upload' ? (
                  <UploadTabPane
                    uploading={uploading}
                    iconNode={
                      uploading ? (
                        <Loader2 size={32} className="animate-spin" />
                      ) : (
                        <Upload size={32} />
                      )
                    }
                    onFileUpload={handleFileUpload}
                  />
                ) : activeTab === 'link' ? (
                  <CloudLinkTabPane
                    linkUrl={linkUrl}
                    setLinkUrl={setLinkUrl}
                    linkName={linkName}
                    setLinkName={setLinkName}
                    linkError={linkError}
                    onSubmit={handleLinkSubmit}
                  />
                ) : (
                  <div>
                    {/* Search */}
                    <div style={{ position: 'relative', marginBottom: '1rem' }}>
                      <Search
                        size={16}
                        style={{
                          position: 'absolute',
                          left: '1rem',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          color: 'var(--ml-color-text-muted, #999)',
                        }}
                      />
                      <input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search mission files..."
                        aria-label="Search mission files"
                        style={{
                          width: '100%',
                          padding: '0.75rem 1rem 0.75rem 2.5rem',
                          borderRadius: '12px',
                          border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
                          background: 'var(--ml-glass-surface-bg)',
                          fontSize: '0.85rem',
                          outline: 'none',
                        }}
                      />
                    </div>

                    {loading ? (
                      <div style={{ textAlign: 'center', padding: '2rem' }}>
                        <Loader2
                          size={24}
                          className="animate-spin"
                          color="var(--ml-color-accent-gold)"
                        />
                      </div>
                    ) : filteredFiles.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {filteredFiles.map((file) => (
                          <FileRow
                            key={file.id}
                            file={file}
                            onClick={() => {
                              onSelect({
                                name: file.label,
                                url: file.metadata?.url || file.content,
                                type: file.type || 'text/plain',
                                source: 'database',
                                id: file.id,
                              });
                              onClose();
                            }}
                          />
                        ))}
                      </div>
                    ) : (
                      <div
                        style={{
                          textAlign: 'center',
                          padding: '2rem',
                          color: 'var(--ml-color-text-muted, #999)',
                          fontSize: '0.85rem',
                        }}
                      >
                        No files found.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ModalDepthContext.Provider>,
    document.body,
  );
};

export default FileSelectionModal;
