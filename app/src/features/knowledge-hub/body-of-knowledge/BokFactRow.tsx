/**
 * One fact in a Body-of-Knowledge section: the fact text, a source pill, and,
 * for memory-backed facts an admin can manage, inline Edit / Forget.
 *
 * Only memory facts carry a `memoryId`, so only they become editable in place;
 * typed-source facts (mission, programs, grants, funding, team) are derived from
 * records that live in their own workspaces, so this row shows them read-only
 * with their source pill. Correcting a memory fact supersedes it (the existing
 * memory-correction flow); forgetting retires it. Both re-load the page.
 */
import React, { useState } from 'react';
import { Check, PencilLine, Trash2, X } from 'lucide-react';

import { typography } from '@styles/tokens';
import { HUB_TOKENS, hubPillStyle, hubTextAreaStyle } from '../knowledgeHubTokens';
import { MemoryActionButton } from '../memories/MemoryActionButton';
import type { BokFact } from './bokSections';

export interface BokFactRowProps {
  fact: BokFact;
  badge: string;
  /** Whether the pill reads as the confident gold provenance (org-provided). */
  badgeAccent: boolean;
  /** Admin who can edit memory-backed facts in place. */
  canEdit: boolean;
  onCorrect: (memoryId: string, entityVersion: number | null, nextContent: string) => Promise<void>;
  onForget: (memoryId: string, entityVersion: number | null) => Promise<void>;
}

export function BokFactRow({
  fact,
  badge,
  badgeAccent,
  canEdit,
  onCorrect,
  onForget,
}: BokFactRowProps) {
  const editable = canEdit && Boolean(fact.memoryId);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(fact.value);
  const [busy, setBusy] = useState(false);

  const beginEdit = () => {
    setDraft(fact.value);
    setEditing(true);
  };

  const save = async () => {
    const next = draft.trim();
    if (!fact.memoryId || busy) return;
    if (!next || next === fact.value.trim()) {
      setEditing(false);
      return;
    }
    setBusy(true);
    try {
      await onCorrect(fact.memoryId, fact.entityVersion ?? null, next);
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  const forget = async () => {
    if (!fact.memoryId || busy) return;
    setBusy(true);
    try {
      await onForget(fact.memoryId, fact.entityVersion ?? null);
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
              setDraft(fact.value);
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
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: '0.75rem',
        flexWrap: 'wrap',
      }}
    >
      <span
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.6rem',
          fontSize: typography.base,
          color: HUB_TOKENS.ink,
          lineHeight: typography.loose,
          minWidth: 0,
        }}
      >
        {/* A colleague is a face, not a row. Only team facts carry one. */}
        {fact.imageUrl ? (
          <img
            src={fact.imageUrl}
            alt=""
            aria-hidden
            style={{
              width: 28,
              height: 28,
              borderRadius: '50%',
              objectFit: 'cover',
              flexShrink: 0,
              marginTop: '0.1rem',
            }}
          />
        ) : null}
        <span style={{ minWidth: 0 }}>
          {fact.label ? (
            <strong style={{ fontWeight: typography.bold }}>{fact.label}: </strong>
          ) : null}
          {fact.value}
        </span>
      </span>
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          flexShrink: 0,
        }}
      >
        {editable ? (
          <>
            <button
              type="button"
              onClick={beginEdit}
              disabled={busy}
              title="Edit this fact"
              aria-label="Edit this fact"
              style={iconBtnStyle}
            >
              <PencilLine size={13} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => void forget()}
              disabled={busy}
              title="Forget this fact"
              aria-label="Forget this fact"
              style={iconBtnStyle}
            >
              <Trash2 size={13} aria-hidden />
            </button>
          </>
        ) : null}
        <span style={hubPillStyle(badgeAccent)}>{badge}</span>
      </span>
    </li>
  );
}

const iconBtnStyle: React.CSSProperties = {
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
