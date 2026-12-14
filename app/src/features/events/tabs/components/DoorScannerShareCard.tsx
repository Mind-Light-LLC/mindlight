import React, { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, QrCode, RefreshCw, Trash2 } from 'lucide-react';
import { eventsApi } from '@api';
import { radius, typography } from '@styles/tokens';
import { EVENT_WORKSPACE_TOKENS as T, eventsGlass, ON_ACCENT } from '../../theme/workspaceTokens';
interface CheckinLink {
  id: string;
  label: string | null;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  active: boolean;
}

interface DoorScannerShareCardProps {
  event: { id: string; title?: string };
}

const formatWhen = (value: string | null) =>
  value
    ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : null;

/**
 * Lets an event host mint a no-login door check-in link and hand it to any
 * volunteer's phone (copy the URL or show the QR). Links are time-boxed and
 * revocable; the raw token is shown once at creation and never recoverable.
 */
const DoorScannerShareCard = ({ event }: DoorScannerShareCardProps) => {
  const [links, setLinks] = useState<CheckinLink[]>([]);
  const [freshLink, setFreshLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [minting, setMinting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const refreshLinks = useCallback(async () => {
    const { data, error: listError } = await eventsApi.listCheckinLinks(event.id);
    if (listError) {
      setError(listError.message || 'Could not load door links.');
      return;
    }
    setLinks(data?.links || []);
  }, [event.id]);

  useEffect(() => {
    setFreshLink(null);
    setError('');
    refreshLinks();
  }, [refreshLinks]);

  const mint = async () => {
    setMinting(true);
    setError('');
    const { data, error: mintError } = await eventsApi.createCheckinLink(event.id);
    setMinting(false);
    if (mintError || !data?.token) {
      setError(mintError?.message || 'Could not create a door link.');
      return;
    }
    setFreshLink({
      url: `${window.location.origin}/checkin/${data.token}`,
      expiresAt: data.link?.expiresAt,
    });
    setCopied(false);
    refreshLinks();
  };

  const revoke = async (id: string) => {
    const { error: revokeError } = await eventsApi.revokeCheckinLink(event.id, id);
    if (revokeError) {
      setError(revokeError.message || 'Could not revoke that link.');
      return;
    }
    refreshLinks();
  };

  const copyLink = async () => {
    if (!freshLink) return;
    try {
      await navigator.clipboard.writeText(freshLink.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Copy failed. Select and copy the link manually.');
    }
  };

  const activeCount = links.filter((link) => link.active).length;

  return (
    <div
      style={{
        ...eventsGlass('surface'),
        borderRadius: radius['3xl'],
        padding: '1.5rem',
        display: 'grid',
        gap: '1.1rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <QrCode size={18} color={T.muted} />
          <div
            style={{
              fontSize: typography.md,
              fontWeight: typography.extrabold,
              color: T.ink,
            }}
          >
            Door scanner links
          </div>
        </div>
        <button
          type="button"
          onClick={mint}
          disabled={minting}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            background: T.accent,
            color: ON_ACCENT,
            border: 'none',
            borderRadius: radius.full,
            padding: '0.6rem 1rem',
            fontWeight: typography.bold,
            cursor: minting ? 'default' : 'pointer',
            opacity: minting ? 0.6 : 1,
          }}
        >
          <RefreshCw size={15} />
          {minting ? 'Creating...' : 'Create link'}
        </button>
      </div>

      <div style={{ fontSize: typography.sm, color: T.muted, lineHeight: 1.6 }}>
        Send this link to any volunteer. They open it on their phone to scan tickets at the door
        without logging in. Links expire automatically and can be revoked anytime.
      </div>

      {freshLink ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'auto 1fr',
            gap: '1rem',
            alignItems: 'center',
            padding: '1rem',
            borderRadius: radius['2xl'],
            background: T.card,
            border: `1px solid ${T.borderSubtle}`,
          }}
        >
          <div style={{ background: T.card, padding: '0.4rem', borderRadius: radius.lg }}>
            <QRCodeSVG value={freshLink.url} size={104} />
          </div>
          <div style={{ display: 'grid', gap: '0.55rem', minWidth: 0 }}>
            <div
              style={{
                fontSize: typography.xs,
                color: T.muted,
                fontWeight: typography.bold,
              }}
            >
              NEW LINK · expires {formatWhen(freshLink.expiresAt)}
            </div>
            <div
              style={{
                fontSize: typography.sm,
                color: T.muted,
                wordBreak: 'break-all',
                fontFamily: 'monospace',
              }}
            >
              {freshLink.url}
            </div>
            <button
              type="button"
              onClick={copyLink}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                alignSelf: 'start',
                background: 'transparent',
                color: T.accent,
                border: `1px solid ${T.borderSubtle}`,
                borderRadius: radius.full,
                padding: '0.4rem 0.85rem',
                fontWeight: typography.bold,
                cursor: 'pointer',
              }}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </div>
      ) : null}

      {error ? <div style={{ fontSize: typography.sm, color: T.danger }}>{error}</div> : null}

      {links.length > 0 ? (
        <div style={{ display: 'grid', gap: '0.5rem' }}>
          <div
            style={{
              fontSize: typography.xs,
              color: T.muted,
              fontWeight: typography.bold,
            }}
          >
            {activeCount} active · {links.length} total
          </div>
          {links.slice(0, 6).map((link) => (
            <div
              key={link.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.65rem 0.85rem',
                borderRadius: radius.xl,
                background: `${T.inkWash}`,
                opacity: link.active ? 1 : 0.55,
              }}
            >
              <div style={{ display: 'grid', gap: '0.15rem', minWidth: 0 }}>
                <div
                  style={{
                    fontSize: typography.sm,
                    color: T.muted,
                    fontWeight: typography.semibold,
                  }}
                >
                  {link.active ? 'Active' : link.revokedAt ? 'Revoked' : 'Expired'}
                  {link.lastUsedAt ? ` · used ${formatWhen(link.lastUsedAt)}` : ''}
                </div>
                <div style={{ fontSize: typography.xs, color: T.muted }}>
                  Expires {formatWhen(link.expiresAt)}
                </div>
              </div>
              {link.active ? (
                <button
                  type="button"
                  onClick={() => revoke(link.id)}
                  aria-label="Revoke link"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    background: 'transparent',
                    color: T.danger,
                    border: `1px solid ${T.danger}40`,
                    borderRadius: radius.full,
                    padding: '0.35rem 0.7rem',
                    fontSize: typography.xs,
                    fontWeight: typography.bold,
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={13} />
                  Revoke
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default DoorScannerShareCard;
