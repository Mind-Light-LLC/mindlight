import React from 'react';
import { Camera, CheckCircle2 } from 'lucide-react';

export interface PhotoAttachmentSpec {
  badge: string;
  title: string;
  detail: string;
  accentFrom: string;
  accentTo: string;
  imageSrc?: string;
}

export function IMessagePhotoBubble({
  photo,
  caption,
}: {
  photo: PhotoAttachmentSpec;
  caption: string;
}): JSX.Element {
  return (
    <div
      data-testid="imessage-photo-bubble"
      style={{
        width: 196,
        borderRadius: 16,
        overflow: 'hidden',
        border: '1px solid rgba(9, 9, 11, 0.1)',
        boxShadow: '0 8px 18px rgba(9, 9, 11, 0.14)',
        background: `linear-gradient(145deg, ${photo.accentFrom} 0%, ${photo.accentTo} 100%)`,
        color: '#f8f7f4',
      }}
    >
      {photo.imageSrc ? (
        <div style={{ position: 'relative', width: '100%', height: 158, background: '#ece8df' }}>
          <img
            src={photo.imageSrc}
            alt={photo.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          <div
            style={{
              position: 'absolute',
              top: 6,
              left: 6,
              right: 6,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '2px 7px',
                borderRadius: 999,
                background: 'rgba(9, 9, 11, 0.76)',
                color: '#f8f7f4',
                fontSize: 8,
                fontWeight: 700,
                letterSpacing: '0.06em',
              }}
            >
              <Camera size={9} aria-hidden="true" />
              {photo.badge}
            </span>
            <span
              style={{
                width: 18,
                height: 18,
                borderRadius: 999,
                background: 'rgba(16, 185, 129, 0.92)',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckCircle2 size={11} aria-hidden="true" />
            </span>
          </div>
        </div>
      ) : (
        <div
          style={{
            padding: '10px 11px 9px',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            minHeight: 92,
            justifyContent: 'space-between',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 8.5,
              fontWeight: 700,
              letterSpacing: '0.07em',
              opacity: 0.85,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Camera size={10} aria-hidden="true" />
              {photo.badge}
            </span>
            <CheckCircle2 size={11} aria-hidden="true" />
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 800, lineHeight: 1.2 }}>{photo.title}</div>
            <div style={{ fontSize: 10, opacity: 0.84, marginTop: 2, lineHeight: 1.3 }}>
              {photo.detail}
            </div>
          </div>
        </div>
      )}

      <div
        style={{
          padding: '6px 10px',
          background: '#007aff',
          color: '#ffffff',
          fontSize: 11,
          lineHeight: 1.3,
        }}
      >
        {caption}
      </div>
    </div>
  );
}
