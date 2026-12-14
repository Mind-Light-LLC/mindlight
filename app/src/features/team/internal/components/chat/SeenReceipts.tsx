import React from 'react';

export type SeenReader = { name: string; avatarSrc: string };

interface SeenReceiptsProps {
  readers: SeenReader[];
}

/** Small right-aligned "Seen by" row shown under the last message. */
const SeenReceipts = ({ readers }: SeenReceiptsProps) => {
  if (readers.length === 0) return null;

  const label =
    readers.length <= 3
      ? `Seen by ${readers.map((r) => r.name.split(' ')[0]).join(', ')}`
      : `Seen by ${readers.length}`;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: '0.4rem',
        padding: '0.15rem 0.5rem 0.25rem',
      }}
      title={readers.map((r) => r.name).join(', ')}
    >
      <div style={{ display: 'flex' }}>
        {readers.slice(0, 4).map((r, i) => (
          <img
            key={r.name + i}
            src={r.avatarSrc}
            alt={r.name}
            style={{
              width: 16,
              height: 16,
              borderRadius: '50%',
              objectFit: 'cover',
              border: '1.5px solid #fff',
              marginLeft: i === 0 ? 0 : -6,
            }}
          />
        ))}
      </div>
      <span style={{ fontSize: '0.62rem', color: 'var(--ml-color-text-muted)', fontWeight: 600 }}>
        {label}
      </span>
    </div>
  );
};

export default SeenReceipts;
