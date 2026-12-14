import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, Edit3, RefreshCw } from 'lucide-react';
import { TONES } from './writing-copilot/constants';
import DraftHistoryPanel from './writing-copilot/DraftHistoryPanel';
import WritingCopilotHeader from './writing-copilot/WritingCopilotHeader';
import type { NarrativeDraft } from '../../hooks/complianceDraftModel';

import { FINANCIAL_NEUTRAL_SURFACE, FINANCIAL_TAB_ACCENT } from '../../theme/financialGlassTheme';
type Props = {
  narrative: string;
  onNarrativeChange: (text: string) => void;
  onRewrite: (tone: string, instruction: string) => void;
  rewriting: boolean;
  drafts: NarrativeDraft[];
  onRestoreDraft: (index: number) => void;
  narrativeSaved?: boolean;
  canRewrite?: boolean;
};
const WritingCopilot = ({
  narrative,
  onNarrativeChange,
  onRewrite,
  rewriting,
  drafts,
  onRestoreDraft,
  narrativeSaved = false,
  canRewrite = true,
}: Props) => {
  const [editing, setEditing] = useState(false);
  const [selectedTone, setSelectedTone] = useState('professional');
  const [customInstruction, setCustomInstruction] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  return (
    <div
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        border: '1px solid rgba(0,0,0,0.06)',
        borderRadius: '24px',
        padding: '2rem',
      }}
    >
      <WritingCopilotHeader
        narrative={narrative}
        draftCount={drafts.length}
        showHistory={showHistory}
        onToggleHistory={() => setShowHistory(!showHistory)}
      />

      {/* Draft History Panel */}
      <DraftHistoryPanel
        show={showHistory}
        drafts={drafts}
        onRestore={(i) => {
          onRestoreDraft(i);
          setShowHistory(false);
        }}
      />

      {/* Narrative Editor */}
      <div
        style={{
          padding: editing ? '0' : '1.5rem',
          borderRadius: '16px',
          background: editing ? 'transparent' : FINANCIAL_NEUTRAL_SURFACE.background,
          border: editing ? 'none' : '1px solid rgba(34, 197, 94,0.15)',
          position: 'relative',
          minHeight: '100px',
        }}
      >
        {!editing ? (
          <>
            <div
              style={{
                position: 'absolute',
                top: '10px',
                left: '18px',
                fontSize: '2.5rem',
                color: 'rgba(34, 197, 94,0.15)',
                fontFamily: 'serif',
              }}
            >
              &ldquo;
            </div>
            <p
              onClick={() => setEditing(true)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  setEditing(true);
                }
              }}
              role="button"
              tabIndex={0}
              style={{
                fontSize: '1rem',
                lineHeight: '1.8',
                color: 'var(--ml-color-text-primary, #333)',
                margin: 0,
                fontFamily: '"Georgia", serif',
                paddingLeft: '0.8rem',
                cursor: 'text',
                minHeight: '60px',
                overflowWrap: 'anywhere',
              }}
            >
              {narrative || 'Click to write your program accomplishment statement...'}
            </p>
            <div
              style={{
                position: 'absolute',
                bottom: '4px',
                right: '18px',
                fontSize: '2.5rem',
                color: 'rgba(34, 197, 94,0.15)',
                fontFamily: 'serif',
                transform: 'rotate(180deg)',
              }}
            >
              &ldquo;
            </div>
            <button
              onClick={() => setEditing(true)}
              style={{
                position: 'absolute',
                top: '10px',
                right: '10px',
                padding: '0.3rem 0.5rem',
                borderRadius: '8px',
                background: 'rgba(0,0,0,0.04)',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontSize: '0.65rem',
                fontWeight: '700',
                color: 'var(--ml-color-text-muted, #888)',
              }}
            >
              <Edit3 size={12} /> Edit
            </button>
          </>
        ) : (
          <textarea
            value={narrative}
            onChange={(e) => onNarrativeChange(e.target.value)}
            onBlur={() => setEditing(false)}
            autoFocus
            style={{
              width: '100%',
              boxSizing: 'border-box',
              minHeight: '150px',
              padding: '1.25rem',
              borderRadius: '16px',
              border: '2px solid rgba(34, 197, 94,0.3)',
              fontSize: '1rem',
              lineHeight: '1.8',
              fontFamily: '"Georgia", serif',
              color: 'var(--ml-color-text-primary, #333)',
              background: FINANCIAL_NEUTRAL_SURFACE.background,
              resize: 'vertical',
              outline: 'none',
            }}
            placeholder="Write your program accomplishment statement here..."
          />
        )}
      </div>

      {/* Tone Selector + Rewrite */}
      <div
        style={{
          marginTop: '1rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}
      >
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-muted, #888)',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          Tone:
        </span>
        {TONES.map((tone) => (
          <button
            key={tone.id}
            onClick={() => setSelectedTone(tone.id)}
            style={{
              padding: '0.4rem 0.75rem',
              borderRadius: '10px',
              border: `1px solid ${selectedTone === tone.id ? '#22c55e' : 'rgba(0,0,0,0.08)'}`,
              background:
                selectedTone === tone.id
                  ? 'rgba(34, 197, 94, 0.08)'
                  : FINANCIAL_NEUTRAL_SURFACE.background,
              cursor: 'pointer',
              fontSize: '0.75rem',
              fontWeight: '700',
              color: selectedTone === tone.id ? '#22c55e' : 'var(--ml-color-text-muted, #666)',
              transition: 'all 0.15s',
            }}
          >
            {tone.label}
          </button>
        ))}

        <div style={{ flex: 1 }} />

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.5rem',
            alignItems: 'center',
            maxWidth: '100%',
          }}
        >
          <input
            type="text"
            value={customInstruction}
            onChange={(e) => setCustomInstruction(e.target.value)}
            placeholder="Optional rewrite instruction"
            style={{
              padding: '0.4rem 0.75rem',
              borderRadius: '10px',
              border: '1px solid rgba(0,0,0,0.08)',
              fontSize: '0.75rem',
              width: '200px',
              maxWidth: '100%',
              boxSizing: 'border-box',
              outline: 'none',
              color: 'var(--ml-color-text-primary, #333)',
            }}
          />
          <button
            onClick={() => {
              onRewrite(selectedTone, customInstruction);
              setCustomInstruction('');
            }}
            disabled={!canRewrite || rewriting || !narrative}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: '10px',
              background: rewriting ? FINANCIAL_NEUTRAL_SURFACE.background : FINANCIAL_TAB_ACCENT,
              border: 'none',
              color: 'var(--ml-color-text-primary, #111827)',
              cursor: rewriting ? 'wait' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.75rem',
              fontWeight: '800',
            }}
          >
            {rewriting ? (
              <>
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                >
                  <RefreshCw size={13} />
                </motion.div>{' '}
                Rewriting...
              </>
            ) : (
              <>
                <Sparkles size={13} /> Rewrite
              </>
            )}
          </button>
        </div>
      </div>

      <p
        style={{
          fontSize: '0.65rem',
          color: 'var(--ml-color-text-muted, #aaa)',
          marginTop: '0.6rem',
          textAlign: 'center',
        }}
      >
        {narrativeSaved ? 'Narrative draft saved.' : 'Narrative draft is not saved.'} Review against
        your records before filing.
      </p>
    </div>
  );
};

export default WritingCopilot;
