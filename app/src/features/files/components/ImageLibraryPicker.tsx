import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';

import { listImageLibrary, uploadWorkspaceFile, type LibraryImage, type UploadSource } from '@api';
import type { Discipline } from '@lib/disciplines';
import Modal from '@components/ui/Modal';
import { radius, typography } from '@styles/tokens';

/**
 * The image bank picker: a dialog showing every image the org has saved, to
 * reuse one or upload a new one. Backed by `workspace_files`, so it lists
 * exactly the images that genuinely landed through the shared upload contract.
 *
 * `requirePublic` is for public surfaces (event covers, galleries): only images
 * stored in the public media bucket are offered, because a private-bucket URL
 * handed to an anonymous viewer is a dead link. Hidden rows are counted and
 * said out loud rather than silently dropped.
 *
 * Selection hands back the whole LibraryImage; the caller persists
 * `storedUrl` (what an anonymous surface can fetch) rather than the
 * session-signed display URL.
 *
 * Built on the Modal primitive (portal, focus trap, Escape, backdrop,
 * workspaceDialog rung), so it outranks the composer sheet it opens from.
 */

const INK = 'var(--ml-color-text-primary, #1a1a17)';
const MUTED = 'var(--ml-color-text-muted, #6b6a64)';
const BORDER = 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))';

export interface ImageLibraryPickerProps {
  nonprofitId: string;
  /** The door a new upload goes through, e.g. 'event_header'. */
  uploadSource: UploadSource;
  /** Discipline for new uploads, when the surface genuinely knows it. */
  uploadDiscipline?: Discipline;
  /** Only offer images that anonymous surfaces can render. */
  requirePublic?: boolean;
  onSelect: (image: LibraryImage) => void;
  onClose: () => void;
}

export function ImageLibraryPicker({
  nonprofitId,
  uploadSource,
  uploadDiscipline,
  requirePublic = false,
  onSelect,
  onClose,
}: ImageLibraryPickerProps) {
  const [images, setImages] = useState<LibraryImage[]>([]);
  const [hiddenCount, setHiddenCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await listImageLibrary(nonprofitId);
    if (res.error) {
      setError(res.error.message);
      setImages([]);
      setHiddenCount(0);
    } else {
      const usable = requirePublic ? res.data.filter((img) => img.publiclyUsable) : res.data;
      setImages(usable);
      setHiddenCount(res.data.length - usable.length);
    }
    setLoading(false);
  }, [nonprofitId, requirePublic]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUpload = async (file: File) => {
    setUploading(true);
    setError(null);
    const uploaded = await uploadWorkspaceFile({
      nonprofitId,
      file,
      source: uploadSource,
      discipline: uploadDiscipline ?? null,
      title: file.name,
    });
    setUploading(false);
    if (uploaded.error || !uploaded.data) {
      setError(uploaded.error?.message ?? 'That image could not be uploaded.');
      return;
    }
    // A fresh upload is what the user wants to use right now: hand it straight
    // back instead of making them find it in the grid they just left.
    onSelect({
      id: uploaded.data.id,
      title: file.name,
      url: uploaded.data.publicUrl,
      storedUrl: uploaded.data.publicUrl,
      storageBucket: 'nonprofit-public-media',
      publiclyUsable: true,
      mimeType: file.type || null,
      createdAt: null,
    });
  };

  return (
    <Modal isOpen onClose={onClose} size="lg" layer="workspaceDialog">
      <Modal.Header
        title="Your image library"
        subtitle="Images you upload anywhere in the workspace collect here to reuse."
        icon={ImagePlus}
        onClose={onClose}
      >
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.45rem 0.8rem',
            borderRadius: radius.md,
            border: `1px solid ${BORDER}`,
            background: 'transparent',
            color: INK,
            font: 'inherit',
            fontSize: typography.sm,
            fontWeight: 600,
            cursor: uploading ? 'wait' : 'pointer',
          }}
        >
          <ImagePlus size={15} aria-hidden />
          {uploading ? 'Uploading…' : 'Upload new'}
        </button>
      </Modal.Header>

      <Modal.Body>
        {loading ? (
          <p style={{ margin: 0, fontSize: typography.sm, color: MUTED }}>Loading your images…</p>
        ) : images.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2.2rem 1rem' }}>
            <ImagePlus size={26} color={MUTED} aria-hidden />
            <p style={{ margin: '0.6rem 0 0.2rem', fontSize: typography.sm, fontWeight: 600 }}>
              No saved images yet
            </p>
            <p style={{ margin: 0, fontSize: typography.xs, color: MUTED }}>
              Upload one here and it stays in your library for next time.
            </p>
          </div>
        ) : (
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
              gap: '0.6rem',
            }}
          >
            {images.map((image) => (
              <li key={image.id}>
                <button
                  type="button"
                  onClick={() => onSelect(image)}
                  title={image.title}
                  style={{
                    display: 'block',
                    width: '100%',
                    padding: 0,
                    border: `1px solid ${BORDER}`,
                    borderRadius: radius.lg,
                    overflow: 'hidden',
                    cursor: 'pointer',
                    background: 'transparent',
                  }}
                >
                  <img
                    src={image.url ?? undefined}
                    alt={image.title}
                    loading="lazy"
                    style={{
                      display: 'block',
                      width: '100%',
                      aspectRatio: '4 / 3',
                      objectFit: 'cover',
                    }}
                  />
                </button>
              </li>
            ))}
          </ul>
        )}

        {error ? (
          <p
            role="status"
            style={{
              margin: '0.7rem 0 0',
              fontSize: typography.xs,
              color: 'var(--ml-color-danger)',
            }}
          >
            {error}
          </p>
        ) : null}

        {hiddenCount > 0 ? (
          <p style={{ margin: '0.9rem 0 0', fontSize: typography.xs, color: MUTED }}>
            {hiddenCount} image{hiddenCount === 1 ? '' : 's'} in your documents library can&apos;t
            be used here because this image will be shown publicly.
          </p>
        ) : null}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleUpload(file);
            e.target.value = '';
          }}
        />
      </Modal.Body>
    </Modal>
  );
}

export default ImageLibraryPicker;
