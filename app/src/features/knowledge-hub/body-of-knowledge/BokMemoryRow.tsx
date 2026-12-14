/**
 * One approved memory on an entity page. Admins can correct or forget it in
 * place; everyone else reads the sentence. Typed-source fields stay elsewhere.
 */
import React, { useState } from 'react';
import { Check, PencilLine, Trash2, X } from 'lucide-react';

import { typography } from '@styles/tokens';
import { HUB_TOKENS, hubTextAreaStyle } from '../knowledgeHubTokens';
import { MemoryActionButton } from '../memories/MemoryActionButton';
import type { MemoryEntry } from '../types';

export interface BokMemoryRowProps {
  entry: MemoryEntry;
  canManage: boolean;
  onCorrect: (memoryId: string, entityVersion: number | null, nextContent: string) => Promise<void>;
  onForget: (memoryId: string, entityVersion: number | null) => Promise<void>;
}

export function BokMemoryRow({ entry, canManage, onCorrect, onForget }: BokMemoryRowProps) {
  const content = (entry.content || '').trim();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(content);
  const [busy, setBusy] = useState(false);
  const memoryId = entry.id;

  const save = async () => {
    const next = draft.trim();
    if (!memoryId || busy) return;
    if (!next || next === content) {
      setEditing(false);
      return;
    }
    setBusy(true);
    try {
      await onCorrect(memoryId, entry.entity_version ?? null, next);
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <li style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label="Edit this fact"
          style={{ ...hubTextAreaStyle, minHeight: '72px' }}
        />
        <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
          <MemoryActionButton
            label="Cancel"
            tone="neutral"
            icon={X}
            onClick={() => {
              setEditing(false);
              setDraft(content);
            }}
          />
          <MemoryActionButton
            label={busy ? 'Saving.' : 'Save'}
            tone="success"
            icon={Check}
            onClick={() => void save()}
          />
        </div>
      </li>
    );
  }

  return (
    <li
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: '0.65rem',
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: typography.sm,
          color: HUB_TOKENS.ink,
          lineHeight: 1.5,
          minWidth: 0,
        }}
      >
        {content}
      </p>
      {canManage && memoryId ? (
        <span style={{ display: 'inline-flex', gap: '0.25rem', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => {
              setDraft(content);
              setEditing(true);
            }}
            disabled={busy}
            aria-label="Edit this fact"
            title="Edit this fact"
            style={iconBtn}
          >
            <PencilLine size={13} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => void onForget(memoryId, entry.entity_version ?? null)}
            disabled={busy}
            aria-label="Forget this fact"
            title="Forget this fact"
            style={iconBtn}
          >
            <Trash2 size={13} aria-hidden />
          </button>
        </span>
      ) : null}
    </li>
  );
}

const iconBtn: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 26,
  height: 26,
  borderRadius: '8px',
  border: `1px solid ${HUB_TOKENS.borderSubtle}`,
  background: 'transparent',
  color: HUB_TOKENS.muted,
  cursor: 'pointer',
};
