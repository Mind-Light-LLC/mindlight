import React from 'react';
import { FileText, Check, Link2, Upload } from 'lucide-react';

/**
 * The tab switch, file row, upload pane, and cloud-link pane of the chat
 * attachment picker. Split out of `FileSelectionModal` on 2026-09-02 (D1.1c)
 * so the modal stays under the modularity cap once it composes the Modal contract.
 */

/** Max direct upload size in Team Chat (100 MB). Larger files use Cloud Link. */
export const MAX_CHAT_FILE_SIZE = 100 * 1024 * 1024;

export const UploadTabPane = ({
  uploading,
  iconNode,
  onFileUpload,
}: {
  uploading: boolean;
  iconNode: React.ReactNode;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) => (
  <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
    <div
      style={{
        width: '64px',
        height: '64px',
        borderRadius: '50%',
        background: 'rgba(212, 175, 55, 0.1)',
        color: 'var(--ml-color-accent-gold)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        margin: '0 auto 1.5rem',
      }}
    >
      {iconNode ?? <Upload size={32} />}
    </div>
    <h4 style={{ margin: '0 0 0.5rem', color: 'var(--ml-color-text-primary)' }}>
      {uploading ? 'Uploading your file...' : 'Choose a file to upload'}
    </h4>
    <p
      style={{
        fontSize: '0.85rem',
        color: 'var(--ml-color-text-muted, #999)',
        marginBottom: '2rem',
      }}
    >
      Images, PDFs, videos, or documents up to 100 MB (use Cloud Link for multi-GB files)
    </p>
    <input type="file" id="file-upload" hidden onChange={onFileUpload} disabled={uploading} />
    <label
      htmlFor="file-upload"
      style={{
        background: 'var(--ml-color-accent-gold)',
        color: '#fff',
        padding: '0.75rem 2rem',
        borderRadius: '12px',
        fontWeight: '700',
        fontSize: '0.9rem',
        cursor: uploading ? 'wait' : 'pointer',
        boxShadow: '0 4px 12px rgba(212, 175, 55, 0.2)',
        display: 'inline-block',
      }}
    >
      Select File
    </label>
  </div>
);

const PROVIDER_MATCHERS: ReadonlyArray<[string, string]> = [
  ['drive.google.com', 'Google Drive'],
  ['docs.google.com', 'Google Drive'],
  ['dropbox.com', 'Dropbox'],
  ['onedrive.live.com', 'OneDrive'],
  ['sharepoint.com', 'OneDrive'],
  ['frame.io', 'Frame.io'],
  ['box.com', 'Box'],
  ['vimeo.com', 'Video Link'],
  ['youtube.com', 'Video Link'],
  ['youtu.be', 'Video Link'],
];

export function parseCloudLink(
  rawUrl: string,
  customName: string,
): { url: string; name: string; providerLabel: string } | { error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { error: 'Enter an HTTPS link to share.' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { error: 'Enter a valid HTTPS URL (for example, https://drive.google.com/...).' };
  }
  if (parsed.protocol !== 'https:') return { error: 'Only secure https:// links can be attached.' };

  const host = parsed.hostname.toLowerCase();
  const providerLabel =
    PROVIDER_MATCHERS.find(([domain]) => host.includes(domain))?.[1] ?? 'Cloud Link';

  const cleanName = customName.trim();
  if (cleanName) return { url: parsed.toString(), name: cleanName, providerLabel };

  const segments = parsed.pathname.split('/').filter(Boolean);
  const lastSegment = segments[segments.length - 1];
  const fallbackName =
    lastSegment && lastSegment !== 'view' && lastSegment !== 'edit'
      ? decodeURIComponent(lastSegment).slice(0, 60)
      : `${providerLabel} file`;

  return { url: parsed.toString(), name: fallbackName, providerLabel };
}

export const TabButton = ({ active, onClick, icon: Icon, label }) => (
  <button
    type="button"
    role="tab"
    aria-selected={active}
    onClick={onClick}
    style={{
      flex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '0.5rem',
      padding: '0.6rem',
      background: active ? 'var(--ml-glass-surface-bg)' : 'transparent',
      border: 'none',
      borderRadius: '8px',
      boxShadow: active ? '0 2px 8px rgba(0,0,0,0.05)' : 'none',
      color: active ? 'var(--ml-color-accent-gold)' : '#999',
      fontSize: '0.85rem',
      fontWeight: active ? '700' : '600',
      cursor: 'pointer',
      transition: 'all 0.2s',
    }}
  >
    <Icon size={16} />
    {label}
  </button>
);

export const FileRow = ({ file, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    style={{
      width: '100%',
      padding: '0.75rem 1rem',
      background: 'var(--ml-color-surface-card, #fff)',
      border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.04))',
      borderRadius: '12px',
      display: 'flex',
      alignItems: 'center',
      gap: '1rem',
      textAlign: 'left',
      cursor: 'pointer',
      transition: 'all 0.15s',
    }}
    onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--ml-glass-surface-bg)')}
    onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--ml-glass-surface-bg)')}
  >
    <div
      style={{
        width: '36px',
        height: '36px',
        borderRadius: '8px',
        background: 'rgba(59, 130, 246, 0.1)',
        color: '#3b82f6',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <FileText size={18} />
    </div>
    <div style={{ flex: 1 }}>
      <div
        style={{
          fontSize: '0.85rem',
          fontWeight: '700',
          color: 'var(--ml-color-text-primary)',
          marginBottom: '0.1rem',
        }}
      >
        {file.label}
      </div>
      <div style={{ fontSize: '0.7rem', color: 'var(--ml-color-text-muted, #999)' }}>
        {file.category || 'General'} · {new Date(file.created_at).toLocaleDateString()}
      </div>
    </div>
    <div style={{ color: 'var(--ml-color-accent-gold)' }}>
      <Check size={16} />
    </div>
  </button>
);

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.7rem 0.9rem',
  borderRadius: '10px',
  border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.1))',
  background: 'var(--ml-glass-surface-bg)',
  color: 'var(--ml-color-text-primary)',
  fontSize: '0.85rem',
  outline: 'none',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.78rem',
  fontWeight: 700,
  color: 'var(--ml-color-text-primary)',
  marginBottom: '0.35rem',
};

interface CloudLinkTabPaneProps {
  linkUrl: string;
  setLinkUrl: (val: string) => void;
  linkName: string;
  setLinkName: (val: string) => void;
  linkError: string | null;
  onSubmit: (e: React.FormEvent) => void;
}

export const CloudLinkTabPane = ({
  linkUrl,
  setLinkUrl,
  linkName,
  setLinkName,
  linkError,
  onSubmit,
}: CloudLinkTabPaneProps) => (
  <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.85rem 1rem',
        borderRadius: '12px',
        background: 'var(--ml-glass-surface-bg)',
        border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
      }}
    >
      <div
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '10px',
          background: 'rgba(212, 175, 55, 0.12)',
          color: 'var(--ml-color-accent-gold)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <Link2 size={18} />
      </div>
      <div
        style={{ fontSize: '0.8rem', color: 'var(--ml-color-text-muted, #666)', lineHeight: 1.4 }}
      >
        Share multi-GB video cuts, datasets, or folders from Google Drive, Dropbox, OneDrive, or
        Frame.io without upload size limits.
      </div>
    </div>

    <div>
      <label htmlFor="cloud-link-url" style={labelStyle}>
        Cloud file URL
      </label>
      <input
        id="cloud-link-url"
        type="url"
        value={linkUrl}
        onChange={(e) => setLinkUrl(e.target.value)}
        placeholder="https://drive.google.com/file/d/..."
        style={inputStyle}
      />
    </div>

    <div>
      <label htmlFor="cloud-link-name" style={labelStyle}>
        Display title (optional)
      </label>
      <input
        id="cloud-link-name"
        type="text"
        value={linkName}
        onChange={(e) => setLinkName(e.target.value)}
        placeholder="e.g. Gala Rough Cut v3 (4.2 GB)"
        style={inputStyle}
      />
    </div>

    {linkError && (
      <div
        role="alert"
        style={{
          fontSize: '0.78rem',
          color: 'var(--ml-color-danger, #dc2626)',
          fontWeight: 600,
        }}
      >
        {linkError}
      </div>
    )}

    <button
      type="submit"
      style={{
        background: 'var(--ml-color-accent-gold)',
        color: '#fff',
        padding: '0.75rem 1.5rem',
        borderRadius: '12px',
        border: 'none',
        fontWeight: 700,
        fontSize: '0.88rem',
        cursor: 'pointer',
        alignSelf: 'flex-end',
      }}
    >
      Attach Link
    </button>
  </form>
);
