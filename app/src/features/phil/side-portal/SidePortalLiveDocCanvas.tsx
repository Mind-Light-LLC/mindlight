/**
 * Live branded paper canvas for editing reports in SidePortalLiveDraftView.
 * Renders the org's logo (clickable to swap), brand colors, chosen font,
 * drag-and-drop image gallery, and inline-editable document body so what you
 * edit is what exports to PDF / Word / CSV. No em dashes.
 */
import React, { useRef, useState } from 'react';
import { ImagePlus, ShieldCheck, X } from 'lucide-react';
import type { SidePortalDocImage, SidePortalDocStyle } from './sidePortalDocStyle';

export interface SidePortalLiveDocCanvasProps {
  orgName: string;
  title: string;
  body: string;
  bodyLabel?: string;
  style: SidePortalDocStyle;
  images: readonly SidePortalDocImage[];
  citations: readonly string[];
  isStreaming: boolean;
  onBodyChange: (next: string) => void;
  onUploadLogo: (file: File) => void;
  onDropImageFile: (file: File) => void;
  onRemoveImage: (id: string) => void;
}

export function SidePortalLiveDocCanvas({
  orgName,
  title,
  body,
  bodyLabel,
  style,
  images,
  citations,
  isStreaming,
  onBodyChange,
  onUploadLogo,
  onDropImageFile,
  onRemoveImage,
}: SidePortalLiveDocCanvasProps) {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!dragActive) setDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
    if (file) onDropImageFile(file);
  };

  return (
    <div
      data-testid="side-portal-live-doc-canvas"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        padding: '10px',
        borderRadius: '14px',
        background: 'var(--ml-color-bg-surface)',
        border: dragActive
          ? `2px dashed ${style.primaryColor}`
          : '1px solid var(--ml-color-border-subtle)',
        transition: 'border-color 0.16s ease',
      }}
    >
      <div
        style={{
          background: 'var(--ml-color-bg-elevated)',
          color: 'var(--ml-color-text-primary)',
          borderRadius: '10px',
          border: '1px solid var(--ml-color-border-subtle)',
          boxShadow: '0 4px 16px rgba(15, 14, 11, 0.06)',
          overflow: 'hidden',
          fontFamily: style.fontFamily,
        }}
      >
        {/* Branded top stripe */}
        <div
          style={{
            height: '5px',
            background: `linear-gradient(90deg, ${style.primaryColor} 72%, ${style.accentColor} 72%)`,
          }}
        />

        <div
          style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}
        >
          {/* Branded letterhead with clickable org logo */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              paddingBottom: '9px',
              borderBottom: `1.5px solid ${style.primaryColor}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <button
                type="button"
                data-testid="side-portal-logo-upload-btn"
                onClick={() => logoInputRef.current?.click()}
                title="Click to upload or change organization logo"
                aria-label="Upload organization logo"
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  border: style.logoDataUrl ? '1px solid var(--ml-color-border-subtle)' : 'none',
                  background: style.logoDataUrl
                    ? 'var(--ml-color-bg-elevated)'
                    : style.primaryColor,
                  color: 'var(--ml-color-bg-elevated)',
                  fontWeight: 700,
                  fontSize: '12px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  padding: 0,
                  flexShrink: 0,
                }}
              >
                {style.logoDataUrl ? (
                  <img
                    src={style.logoDataUrl}
                    alt={`${orgName} logo`}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  orgName.slice(0, 2).toUpperCase()
                )}
              </button>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                aria-label="Organization logo file input"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadLogo(file);
                  e.target.value = '';
                }}
                style={{ display: 'none' }}
              />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 800,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    color: style.primaryColor,
                  }}
                >
                  {orgName}
                </div>
                <div
                  style={{
                    fontSize: '15px',
                    fontWeight: 700,
                    color: 'var(--ml-color-text-primary)',
                    lineHeight: 1.2,
                  }}
                >
                  {title}
                </div>
              </div>
            </div>

            <div
              style={{
                fontSize: '9.5px',
                color: 'var(--ml-color-text-muted)',
                textAlign: 'right',
                flexShrink: 0,
              }}
            >
              <div>{new Date().toISOString().slice(0, 10)}</div>
              {style.matchedSourceName ? (
                <div style={{ color: style.primaryColor, fontWeight: 700, marginTop: '2px' }}>
                  Matched: {style.matchedSourceName}
                </div>
              ) : null}
            </div>
          </div>

          {/* Drag-and-drop embedded images */}
          {images.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {images.map((img) => (
                <div
                  key={img.id}
                  data-testid={`side-portal-doc-image-${img.id}`}
                  style={{
                    position: 'relative',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    border: '1px solid rgba(22, 22, 20, 0.1)',
                  }}
                >
                  <img
                    src={img.src}
                    alt={img.alt}
                    style={{
                      width: '100%',
                      maxHeight: '160px',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${img.alt}`}
                    onClick={() => onRemoveImage(img.id)}
                    style={{
                      position: 'absolute',
                      top: '6px',
                      right: '6px',
                      width: '22px',
                      height: '22px',
                      borderRadius: '999px',
                      border: 0,
                      background: 'var(--ml-color-text-primary)',
                      color: 'var(--ml-color-bg-elevated)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : dragActive ? (
            <div
              style={{
                padding: '14px',
                borderRadius: '8px',
                border: `1.5px dashed ${style.primaryColor}`,
                background: `color-mix(in srgb, ${style.primaryColor} 6%, transparent)`,
                color: style.primaryColor,
                fontSize: '11.5px',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <ImagePlus size={14} aria-hidden="true" />
              <span>Drop image to place into your report</span>
            </div>
          ) : null}

          {/* Inline-editable document body directly on the branded sheet */}
          <textarea
            data-testid="side-portal-draft-body"
            aria-label={bodyLabel || 'Pre-Call Brief'}
            rows={11}
            value={body}
            onChange={(e) => onBodyChange(e.target.value)}
            placeholder={
              isStreaming
                ? 'Phil is drafting from verified workspace records...'
                : 'Click to edit directly in export layout, or drag and drop an image anywhere on this page...'
            }
            style={{
              width: '100%',
              border: `1px solid color-mix(in srgb, ${style.primaryColor} 24%, transparent)`,
              borderRadius: '8px',
              padding: '10px 12px',
              background: 'var(--ml-color-bg-elevated)',
              color: 'var(--ml-color-text-primary)',
              fontSize: '12.5px',
              lineHeight: 1.6,
              fontFamily: style.fontFamily,
              resize: 'vertical',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />

          {/* Compact footer with verified citations */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              paddingTop: '6px',
              borderTop: '1px solid var(--ml-color-border-subtle)',
              fontSize: '10px',
              color: 'var(--ml-color-text-muted)',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <ShieldCheck size={11} color={style.primaryColor} aria-hidden="true" />
              <span>
                {citations.length > 0
                  ? `${citations.length} verified workspace citation${citations.length === 1 ? '' : 's'}`
                  : 'Drop an image anywhere on this sheet · Click logo to swap'}
              </span>
            </span>
            <span>Live Export Preview</span>
          </div>
        </div>
      </div>
    </div>
  );
}
