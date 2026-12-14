/**
 * The kind of event, and the picture on the invite.
 *
 * Picking a kind is the first and highest-leverage tap in the composer: it seeds
 * the title, the description, the cover art, and the admission model, so an
 * organizer who taps "Gala" and nothing else already has a savable event. Every
 * seeded value stays editable; none of them are locked in.
 *
 * Uploading your own cover is still there, just no longer the first thing the
 * screen asks for, because most organizers do not have artwork ready and the old
 * empty dropzone was a wall at step one.
 */
import React from 'react';
import { ImagePlus, X } from 'lucide-react';

import { EVENT_WORKSPACE_TOKENS as T, ON_ACCENT } from '../../theme/workspaceTokens';

import { Chip, ChipRow, Section } from './ComposerPrimitives';
import { EVENT_KINDS, type EventKind } from './eventPresets';

export interface CoverFieldProps {
  kindId: string | null;
  headerImageUrl: string;
  onPickKind: (kind: EventKind) => void;
  onClearImage: () => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
  onFileSelected: (file: File) => void;
  /** Surfaced when a cover upload failed, instead of failing silently. */
  uploadError?: string | null;
  /** Opens the org's image library to reuse a saved image, when wired. */
  onOpenLibrary?: () => void;
}

export function CoverField({
  kindId,
  headerImageUrl,
  onPickKind,
  onClearImage,
  fileInputRef,
  onFileSelected,
  uploadError,
  onOpenLibrary,
}: CoverFieldProps) {
  return (
    <Section label="What kind of event" hint="Sets a starting point you can change">
      <ChipRow>
        {EVENT_KINDS.map((kind) => (
          <Chip
            key={kind.id}
            label={kind.label}
            icon={kind.icon}
            selected={kindId === kind.id}
            onSelect={() => onPickKind(kind)}
          />
        ))}
      </ChipRow>

      <div
        style={{
          position: 'relative',
          borderRadius: '16px',
          overflow: 'hidden',
          border: `1px solid ${T.borderSubtle}`,
          background: T.bgSurface,
          minHeight: '150px',
          display: 'flex',
        }}
      >
        {headerImageUrl ? (
          <>
            <img
              src={headerImageUrl}
              alt="Event cover"
              style={{ width: '100%', height: '180px', objectFit: 'cover', display: 'block' }}
            />
            <button
              type="button"
              onClick={onClearImage}
              aria-label="Remove the cover image"
              style={{
                position: 'absolute',
                top: '10px',
                right: '10px',
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                background: 'var(--ml-media-overlay-scrim)',
                border: 'none',
                color: ON_ACCENT,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={15} />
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
              padding: '1.6rem 1rem',
            }}
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.4rem 1rem',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                color: T.muted,
                font: 'inherit',
              }}
            >
              <ImagePlus size={22} color={T.muted} aria-hidden />
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: T.ink }}>
                Use your own photo
              </span>
              <span style={{ fontSize: '0.74rem' }}>
                {kindId ? 'Optional. A cover is already set.' : 'Optional'}
              </span>
            </button>
            {onOpenLibrary ? (
              <button
                type="button"
                onClick={onOpenLibrary}
                style={{
                  marginTop: '0.5rem',
                  padding: '0.25rem 0.5rem',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  font: 'inherit',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: T.ink,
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
            if (file) onFileSelected(file);
          }}
        />
      </div>

      {uploadError ? (
        <p
          role="status"
          style={{ margin: 0, fontSize: '0.78rem', color: 'var(--ml-color-danger)' }}
        >
          {uploadError}
        </p>
      ) : null}
    </Section>
  );
}
