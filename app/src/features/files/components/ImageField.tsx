import React, { useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';

import { isPublicMediaDoor, uploadWorkspaceFile, type LibraryImage, type UploadSource } from '@api';
import type { Discipline } from '@lib/disciplines';
import { validateImageFile } from '@lib/uploadGuard';
import { useToast } from '@components/ui/Toast';
import { radius, typography } from '@styles/tokens';

import { ImageLibraryPicker } from './ImageLibraryPicker';

/**
 * The one image control every surface uses: preview, upload, reuse a saved
 * image, clear, and one sentence when something fails.
 *
 * It exists because every image surface in the product used to hand-roll its
 * own path, its own compression, its own error copy and its own idea of which
 * bucket to use. Two of them built a path storage RLS could never admit, so
 * every upload was refused for the entire life of the feature; two more wrote
 * publicly-rendered images into the private bucket, which yields a dead link
 * for logged-out visitors. Both classes of bug are unreachable from here: the
 * path and the bucket are decided by the upload contract from the declared
 * door, and no caller can express either one.
 *
 * `source` is the door and is required. It also answers, via
 * `isPublicMediaDoor`, whether the library may offer private images for reuse.
 */

const INK = 'var(--ml-color-text-primary, #1a1a17)';
const MUTED = 'var(--ml-color-text-muted, #6b6a64)';
const BORDER = 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))';

export interface ImageFieldProps {
  nonprofitId: string | null | undefined;
  /** The current image URL, or null/empty when there is none. */
  value: string | null | undefined;
  /** Receives the stored URL to persist, or null when cleared. */
  onChange: (url: string | null) => void;
  /** The door. Decides the bucket, the path, and the filing. */
  source: UploadSource;
  discipline?: Discipline;
  /** Prompt shown in the empty state. */
  label?: string;
  /** Second line in the empty state. */
  hint?: string;
  /** `wide` for covers and backdrops, `square` for logos and marks. */
  shape?: 'wide' | 'square';
  disabled?: boolean;
  /** Test/AT hook for the whole control. */
  ariaLabel?: string;
}

export function ImageField({
  nonprofitId,
  value,
  onChange,
  source,
  discipline,
  label = 'Use your own photo',
  hint = 'Optional',
  shape = 'wide',
  disabled = false,
  ariaLabel,
}: ImageFieldProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  // The receipt door (DR-007), handed to the upload guard.
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const square = shape === 'square';

  const handleFile = async (file: File) => {
    if (!nonprofitId) {
      setError('A workspace is required before you can add an image.');
      return;
    }
    const validation = validateImageFile(file, { toast });
    if (!validation.valid) {
      setError(validation.reason ?? 'That file is not a supported image.');
      return;
    }
    setError(null);
    setUploading(true);
    const uploaded = await uploadWorkspaceFile({
      nonprofitId,
      file,
      source,
      discipline: discipline ?? null,
      title: file.name,
    });
    setUploading(false);
    if (uploaded.error || !uploaded.data) {
      setError(uploaded.error?.message ?? 'That image could not be uploaded.');
      return;
    }
    onChange(uploaded.data.publicUrl);
  };

  const handleLibraryPick = (image: LibraryImage) => {
    setShowLibrary(false);
    setError(null);
    onChange(image.storedUrl ?? image.url);
  };

  return (
    <div aria-label={ariaLabel} style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <div
        style={{
          position: 'relative',
          borderRadius: radius.lg,
          overflow: 'hidden',
          border: `1px solid ${BORDER}`,
          background: 'var(--ml-color-bg-surface, rgba(26, 26, 23, 0.02))',
          width: square ? 120 : '100%',
          minHeight: square ? 120 : 150,
          display: 'flex',
        }}
      >
        {value ? (
          <>
            <img
              src={value}
              alt=""
              style={{
                width: '100%',
                height: square ? 120 : 180,
                objectFit: 'cover',
                display: 'block',
              }}
            />
            <button
              type="button"
              onClick={() => onChange(null)}
              disabled={disabled}
              aria-label="Remove this image"
              style={{
                position: 'absolute',
                top: 8,
                right: 8,
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: 'var(--ml-media-overlay-scrim)',
                border: 'none',
                color: '#fff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={14} />
            </button>
          </>
        ) : (
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: square ? '0.75rem' : '1.6rem 1rem',
            }}
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled || uploading}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.3rem 0.6rem',
                background: 'transparent',
                border: 'none',
                cursor: disabled || uploading ? 'wait' : 'pointer',
                color: MUTED,
                font: 'inherit',
                textAlign: 'center',
              }}
            >
              <ImagePlus size={square ? 18 : 22} color={MUTED} aria-hidden />
              <span
                style={{
                  fontSize: square ? '0.72rem' : '0.85rem',
                  fontWeight: 600,
                  color: INK,
                }}
              >
                {uploading ? 'Uploading…' : label}
              </span>
              {!square ? <span style={{ fontSize: '0.74rem' }}>{hint}</span> : null}
            </button>
            {nonprofitId ? (
              <button
                type="button"
                onClick={() => setShowLibrary(true)}
                disabled={disabled || uploading}
                style={{
                  marginTop: '0.4rem',
                  padding: '0.2rem 0.4rem',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  font: 'inherit',
                  fontSize: square ? '0.68rem' : '0.78rem',
                  fontWeight: 600,
                  color: INK,
                  textDecoration: 'underline',
                  textUnderlineOffset: '3px',
                }}
              >
                or choose a saved image
              </button>
            ) : null}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = '';
          }}
        />
      </div>

      {error ? (
        <p
          role="status"
          style={{ margin: 0, fontSize: typography.xs, color: 'var(--ml-color-danger)' }}
        >
          {error}
        </p>
      ) : null}

      {showLibrary && nonprofitId ? (
        <ImageLibraryPicker
          nonprofitId={nonprofitId}
          uploadSource={source}
          uploadDiscipline={discipline}
          requirePublic={isPublicMediaDoor(source)}
          onSelect={handleLibraryPick}
          onClose={() => setShowLibrary(false)}
        />
      ) : null}
    </div>
  );
}

export default ImageField;
