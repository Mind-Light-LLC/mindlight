/**
 * About narrative card: the editable canonical org narrative
 * (phil_memory_documents) at the top of the Body of Knowledge. View for
 * everyone; Save and Recompile-from-entries are canManage-gated in the UI and
 * enforced server-side by the existing approver check. Entity-version
 * conflicts and quota errors surface verbatim with a reload path, never a
 * silent overwrite.
 *
 * This is now the sole editor for the org memory document (the old
 * PhilMemoryDocumentCard chat mount was retired with the v1/v2 render cluster);
 * it uses the same `@api` calls with hub styling plus the compile-from-entries
 * button.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { PencilLine, RefreshCw, Save, X } from 'lucide-react';

import { intelligenceApi } from '@api';
import { radius, typography } from '@styles/tokens';
import { MemoryActionButton } from '../memories/MemoryActionButton';
import { HUB_TOKENS, hubPanelStyle, hubTextAreaStyle } from '../knowledgeHubTokens';
import { NarrativeBody } from './NarrativeBody';
import { parseNarrativeDocument } from './narrativeDoc';
import type { MemoryDocumentRow } from '../types';

export interface AboutNarrativeCardProps {
  nonprofitId: string;
  canManage: boolean;
  document: MemoryDocumentRow | null;
  loading: boolean;
  onReload: () => Promise<void>;
}

const CONFLICT_SIGNAL = /version|conflict|stale/i;

export function AboutNarrativeCard({
  nonprofitId,
  canManage,
  document,
  loading,
  onReload,
}: AboutNarrativeCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  const content = (document?.content || '').trim();

  // The read view. Prefers the stored section map and falls back to parsing `content`,
  // so a document written before structured_sections existed still renders as a page.
  const narrative = useMemo(
    () =>
      parseNarrativeDocument({
        content: document?.content ?? null,
        structured_sections: document?.structured_sections,
      }),
    [document?.content, document?.structured_sections],
  );

  useEffect(() => {
    if (!editing) setDraft(content);
  }, [content, editing]);

  const surfaceError = (message: string) => {
    setError(message);
    setConflict(CONFLICT_SIGNAL.test(message));
  };

  const handleSave = async () => {
    if (!canManage || busy) return;
    setBusy(true);
    setError(null);
    setConflict(false);
    try {
      const result = await intelligenceApi.saveMemoryDocument({
        nonprofit_id: nonprofitId,
        title: document?.title || 'What Mind Light knows about us',
        content: draft,
        scope: 'nonprofit',
        visibility: 'team',
        expectedEntityVersion: document?.entity_version ?? null,
      });
      if (result.error) {
        surfaceError(result.error.message || 'Could not save the narrative.');
        return;
      }
      setEditing(false);
      await onReload();
    } finally {
      setBusy(false);
    }
  };

  const handleRecompile = async () => {
    if (!canManage || busy) return;
    setBusy(true);
    setError(null);
    setConflict(false);
    try {
      const result = await intelligenceApi.compileMemoryDocumentFromEntries(nonprofitId);
      if (result.error) {
        surfaceError(result.error.message || 'Could not recompile the narrative.');
        return;
      }
      setEditing(false);
      await onReload();
    } finally {
      setBusy(false);
    }
  };

  const handleReloadAfterConflict = async () => {
    setError(null);
    setConflict(false);
    setEditing(false);
    await onReload();
  };

  return (
    <section aria-label="About narrative" style={{ ...hubPanelStyle, gap: '0.75rem' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}
      >
        <h3
          style={{
            margin: 0,
            fontFamily: typography.serif,
            fontSize: typography.lg,
            fontWeight: typography.bold,
            color: HUB_TOKENS.ink,
            lineHeight: 1.2,
          }}
        >
          About
        </h3>
        {canManage && !editing ? (
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <MemoryActionButton
              label="Edit"
              tone="primary"
              icon={PencilLine}
              onClick={() => {
                setDraft(content);
                setEditing(true);
              }}
            />
            <MemoryActionButton
              label={busy ? 'Recompiling.' : 'Recompile from entries'}
              tone="neutral"
              icon={RefreshCw}
              onClick={() => void handleRecompile()}
            />
          </div>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          style={{
            padding: '0.6rem 0.75rem',
            borderRadius: radius.lg,
            background: 'rgba(231, 76, 60, 0.09)',
            border: '1px solid rgba(231, 76, 60, 0.24)',
            color: HUB_TOKENS.ink,
            fontSize: typography.sm,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <span>{error}</span>
          {conflict ? (
            <MemoryActionButton
              label="Reload latest"
              tone="neutral"
              onClick={() => void handleReloadAfterConflict()}
            />
          ) : null}
        </div>
      ) : null}

      {loading ? (
        <div style={{ color: HUB_TOKENS.muted, fontSize: typography.base }}>
          Loading the narrative.
        </div>
      ) : editing ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            aria-label="Edit the About narrative"
            style={{ ...hubTextAreaStyle, minHeight: '160px' }}
          />
          <div style={{ display: 'flex', gap: '0.45rem', justifyContent: 'flex-end' }}>
            <MemoryActionButton
              label="Cancel"
              tone="neutral"
              icon={X}
              onClick={() => {
                setEditing(false);
                setDraft(content);
                setError(null);
                setConflict(false);
              }}
            />
            <MemoryActionButton
              label={busy ? 'Saving.' : 'Save'}
              tone="success"
              icon={Save}
              onClick={() => void handleSave()}
            />
          </div>
        </div>
      ) : narrative.length > 0 ? (
        // Rendered as parsed sections, NOT as the raw string. The document is authored
        // as Markdown server-side, so a pre-wrap dump of `content` showed literal '#'
        // and '-' to the user. Editing still works on the raw text in the textarea
        // above: this is the read view only.
        <NarrativeBody sections={narrative} />
      ) : (
        <p style={{ margin: 0, fontSize: typography.base, color: HUB_TOKENS.muted }}>
          No narrative yet.{' '}
          {canManage
            ? 'Write one, or recompile it from the entries Phil has gathered.'
            : 'An admin can write one or compile it from what Phil has gathered.'}
        </p>
      )}
    </section>
  );
}
