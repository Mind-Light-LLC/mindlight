import { useEffect } from 'react';
import { usePhilMessagesSetter } from '../contexts/PhilStateContext';
import type { PhilMessage } from '../types';

export const PHIL_CONNECT_CONFIRMED_EVENT = 'phil-connect-confirmed';

export interface PhilConnectorStreamArrivalDetail {
  provider: string;
  providerName?: string;
  status?: 'synced' | 'empty' | 'queued';
  syncedCounts?: Record<string, number>;
  totalSynced?: number;
  syncRunId?: string | null;
  destination?: {
    label: string;
    linkText: string;
    href: string;
    modeKey: string;
  };
  message?: string;
}

function isValidArrivalDetail(raw: unknown): raw is PhilConnectorStreamArrivalDetail & {
  status: 'synced' | 'empty' | 'queued';
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const d = raw as Record<string, unknown>;
  const provider = typeof d.provider === 'string' ? d.provider.trim() : '';
  const status = d.status;
  return provider.length > 0 && (status === 'synced' || status === 'empty' || status === 'queued');
}

function formatCountsClause(counts?: Record<string, number>): string {
  if (!counts) return '';
  const entries = Object.entries(counts).filter(
    ([k, v]) =>
      !k.toLowerCase().endsWith('_amount') && typeof v === 'number' && Number.isFinite(v) && v > 0,
  );
  if (entries.length === 0) return '';
  const parts = entries.map(([k, v]) => {
    const n = Math.floor(v);
    const rawNoun = k.replace(/_/g, ' ');
    const noun =
      n === 1 && rawNoun.endsWith('s') && !rawNoun.endsWith('ss') ? rawNoun.slice(0, -1) : rawNoun;
    return `${n.toLocaleString('en-US')} ${noun}`;
  });
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
}

export function formatPhilStreamArrivalText(
  detail: PhilConnectorStreamArrivalDetail & { status: 'synced' | 'empty' | 'queued' },
): string {
  const slug = detail.provider.trim().toLowerCase();
  const label =
    (typeof detail.providerName === 'string' && detail.providerName.trim()) ||
    slug.charAt(0).toUpperCase() + slug.slice(1);
  const linkSuffix =
    detail.destination?.linkText && detail.destination?.href
      ? ` [${detail.destination.linkText}](${detail.destination.href})`
      : '';

  if (detail.status === 'queued') {
    return `${label} connected. Syncing records into your governed record now; I will update this note as soon as the pull finishes.${linkSuffix}`;
  }
  if (detail.status === 'empty') {
    if (typeof detail.message === 'string' && /preview only/i.test(detail.message)) {
      return detail.message.trim();
    }
    return `${label} connected. Initial check completed with 0 new records synced. I will cite ${label} directly as records arrive.${linkSuffix}`;
  }

  const clause =
    formatCountsClause(detail.syncedCounts) ||
    (typeof detail.totalSynced === 'number' && detail.totalSynced > 0
      ? `${Math.floor(detail.totalSynced).toLocaleString('en-US')} records`
      : 'records');

  return `${label} connected and synced ${clause} into your governed record. Ask me directly about anything from ${label}.${linkSuffix}`;
}

export function upsertConnectorArrivalMessages(
  prev: PhilMessage[],
  rawDetail: unknown,
): PhilMessage[] {
  if (!isValidArrivalDetail(rawDetail)) return prev;
  const provider = rawDetail.provider.trim().toLowerCase();
  const runKey =
    typeof rawDetail.syncRunId === 'string' && rawDetail.syncRunId.trim()
      ? rawDetail.syncRunId.trim()
      : 'latest';
  const arrivalKey = `connector-arrival:${provider}:${runKey}`;
  const fallbackQueuedKey = `connector-arrival:${provider}:latest`;
  const content = formatPhilStreamArrivalText(rawDetail);

  const existingIdx = prev.findIndex((row) => {
    const rowKey = row.connectorArrivalKey;
    if (rowKey === arrivalKey) return true;
    if (rowKey === fallbackQueuedKey && row.connectorArrivalStatus === 'queued') return true;
    return false;
  });

  if (existingIdx !== -1) {
    const existing = prev[existingIdx];
    if (existing.content === content && existing.connectorArrivalStatus === rawDetail.status) {
      return prev;
    }
    const next = [...prev];
    next[existingIdx] = {
      ...existing,
      content,
      connectorArrivalKey: arrivalKey,
      connectorArrivalStatus: rawDetail.status,
    };
    return next;
  }

  const arrivalRow: PhilMessage = {
    role: 'assistant',
    content,
    shouldType: false,
    connectorArrivalKey: arrivalKey,
    connectorArrivalProvider: provider,
    connectorArrivalStatus: rawDetail.status,
  };

  if (prev.length === 0) {
    return [{ role: 'assistant', content: '', type: 'system-note' }, arrivalRow];
  }
  return [...prev, arrivalRow];
}

export function usePhilConnectorStreamArrival(options?: { disabled?: boolean }): void {
  const setMessages = usePhilMessagesSetter();
  const disabled = options?.disabled === true;

  useEffect(() => {
    if (disabled || typeof window === 'undefined') return undefined;
    const onConfirmed = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      setMessages((prev) => upsertConnectorArrivalMessages(prev, detail));
    };
    window.addEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onConfirmed);
    return () => window.removeEventListener(PHIL_CONNECT_CONFIRMED_EVENT, onConfirmed);
  }, [disabled, setMessages]);
}

export function PhilConnectorStreamArrivalMount({
  isReadOnlySharedThread = false,
}: {
  isReadOnlySharedThread?: boolean;
}) {
  usePhilConnectorStreamArrival({ disabled: isReadOnlySharedThread });
  return null;
}
