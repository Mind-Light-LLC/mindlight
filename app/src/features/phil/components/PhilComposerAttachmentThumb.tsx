import { neutralGlass } from '@styles/accentGlass';
import React, { useEffect, useState } from 'react';
import { FileText, X } from 'lucide-react';

type PhilComposerAttachmentThumbProps = {
  file: File;
  onRemove: () => void;
};

function fileKind(file: File): 'image' | 'pdf' | 'doc' | 'other' {
  const t = file.type.toLowerCase();
  if (t.startsWith('image/')) return 'image';
  if (t === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) return 'pdf';
  if (t.includes('wordprocessing') || file.name.toLowerCase().match(/\.(doc|docx)$/)) return 'doc';
  return 'other';
}

export function PhilComposerAttachmentThumb({ file, onRemove }: PhilComposerAttachmentThumbProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const kind = fileKind(file);

  useEffect(() => {
    if (kind !== 'image') {
      setObjectUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file, kind]);

  const shellStyle: React.CSSProperties = {
    position: 'relative',
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 12,
    overflow: 'hidden',
    border: '1px solid var(--ml-color-border-subtle, rgba(28, 28, 24, 0.1))',
    background: String(neutralGlass().background),
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };

  const removeBtn = (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onRemove();
      }}
      aria-label={`Remove ${file.name}`}
      style={{
        position: 'absolute',
        top: 2,
        right: 2,
        width: 20,
        height: 20,
        borderRadius: '999px',
        border: 'none',
        background: String(neutralGlass().background),
        color: '#fff',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0,
      }}
    >
      <X size={12} strokeWidth={2.5} aria-hidden />
    </button>
  );

  if (kind === 'image' && objectUrl) {
    return (
      <div title={file.name} style={shellStyle}>
        <img src={objectUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        {removeBtn}
      </div>
    );
  }

  const label = kind === 'pdf' ? 'PDF' : kind === 'doc' ? 'DOC' : kind === 'other' ? 'FILE' : '?';

  return (
    <div title={file.name} style={shellStyle}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 2,
          padding: '4px',
        }}
      >
        <FileText size={18} color="var(--ml-color-text-primary, #8b6c2f)" aria-hidden />
        <span
          style={{
            fontSize: '0.58rem',
            fontWeight: 800,
            letterSpacing: '0.06em',
            color: 'var(--ml-color-text-muted, #78716c)',
          }}
        >
          {label}
        </span>
      </div>
      {removeBtn}
    </div>
  );
}
