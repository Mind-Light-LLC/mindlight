import React, { useState } from 'react';
import { Link2, CheckCircle2 } from 'lucide-react';
import { EXTERNAL_EVENT_PLATFORMS } from './eventOrgDraft';

export interface ExternalEventImportCardProps {
  accent: string;
  onConnectPlatform?: (platformId: string, organizerUrl: string) => void;
}

export const ExternalEventImportCard: React.FC<ExternalEventImportCardProps> = ({
  accent,
  onConnectPlatform,
}) => {
  const [activePlatform, setActivePlatform] = useState<string | null>(null);
  const [organizerUrl, setOrganizerUrl] = useState('');
  const [connectedPlatforms, setConnectedPlatforms] = useState<Record<string, string>>({});

  const platformMeta = EXTERNAL_EVENT_PLATFORMS.find((p) => p.id === activePlatform) ?? null;

  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlatform) return;
    const cleaned = organizerUrl.trim();
    if (!cleaned) return;
    setConnectedPlatforms((prev) => ({ ...prev, [activePlatform]: cleaned }));
    onConnectPlatform?.(activePlatform, cleaned);
    setOrganizerUrl('');
  };

  return (
    <div
      style={{
        padding: '14px 16px',
        borderRadius: 12,
        border: '1px solid var(--ml-color-border-subtle)',
        background: 'var(--ml-color-bg-elevated)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Link2 size={15} style={{ color: accent }} />
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ml-color-text-primary)' }}>
          Import previous events from Eventbrite or other event sites
        </span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {EXTERNAL_EVENT_PLATFORMS.map((platform) => {
          const isSelected = activePlatform === platform.id;
          const isConnected = Boolean(connectedPlatforms[platform.id]);
          return (
            <button
              key={platform.id}
              type="button"
              onClick={() => setActivePlatform(isSelected ? null : platform.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                borderRadius: 999,
                border: isSelected
                  ? `1.5px solid ${accent}`
                  : '1px solid var(--ml-color-border-subtle)',
                background: 'var(--ml-color-surface-card)',
                color: isConnected ? 'var(--ml-color-success-ink)' : 'var(--ml-color-text-primary)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {isConnected ? <CheckCircle2 size={13} /> : null}
              {isConnected ? `${platform.label} linked` : `Connect ${platform.label}`}
            </button>
          );
        })}
      </div>

      {platformMeta ? (
        <form
          onSubmit={handleConnectSubmit}
          style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}
        >
          <span style={{ fontSize: 12, color: 'var(--ml-color-text-muted)' }}>
            {platformMeta.connectHint}
          </span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="url"
              value={organizerUrl}
              onChange={(e) => setOrganizerUrl(e.target.value)}
              placeholder={platformMeta.placeholder}
              aria-label={`${platformMeta.label} organizer URL`}
              style={{
                flex: 1,
                minWidth: 220,
                padding: '8px 10px',
                borderRadius: 8,
                border: '1px solid var(--ml-color-border-subtle)',
                background: 'var(--ml-color-bg-app)',
                color: 'var(--ml-color-text-primary)',
                fontSize: 12,
              }}
            />
            <button
              type="submit"
              style={{
                padding: '8px 14px',
                borderRadius: 8,
                border: 'none',
                background: accent,
                color: 'var(--ml-color-bg-app)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Link {platformMeta.label}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
};
