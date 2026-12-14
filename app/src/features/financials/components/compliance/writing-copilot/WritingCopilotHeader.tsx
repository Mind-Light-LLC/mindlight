import { useState, type CSSProperties } from 'react';
import { Sparkles, CheckCircle2, Copy, RotateCcw } from 'lucide-react';
import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';

type Props = {
  narrative: string;
  draftCount: number;
  showHistory: boolean;
  onToggleHistory: () => void;
};
const buttonStyle: CSSProperties = {
  padding: '0.45rem 0.8rem',
  borderRadius: '10px',
  border: '1px solid rgba(0,0,0,0.08)',
  background: FINANCIAL_NEUTRAL_SURFACE.background,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '0.3rem',
  fontSize: '0.7rem',
  fontWeight: 700,
  color: 'var(--ml-color-text-muted, #666)',
};

export default function WritingCopilotHeader({
  narrative,
  draftCount,
  showHistory,
  onToggleHistory,
}: Props) {
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const copied = copiedText !== null && copiedText === narrative;
  const handleCopy = async () => {
    setCopyFailed(false);
    setCopiedText(null);
    try {
      await navigator.clipboard.writeText(narrative);
      setCopiedText(narrative);
    } catch {
      setCopyFailed(true);
    }
  };
  return (
    <div style={{ marginBottom: '1.5rem' }}>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '1rem' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              flexShrink: 0,
              borderRadius: '14px',
              background: 'rgba(34,197,94,0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Sparkles size={22} color="#22c55e" />
          </div>
          <div>
            <h3
              style={{
                fontSize: '1.15rem',
                fontWeight: 900,
                color: 'var(--ml-color-text-primary, #1a1a1a)',
                margin: 0,
              }}
            >
              Part III Writing Copilot
            </h3>
            <p
              style={{
                fontSize: '0.75rem',
                color: 'var(--ml-color-text-muted, #888)',
                margin: '0.15rem 0 0',
              }}
            >
              Edit your program accomplishment statement. AI rewrites available.
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {draftCount > 1 && (
            <button
              type="button"
              aria-pressed={showHistory}
              onClick={onToggleHistory}
              style={buttonStyle}
            >
              <RotateCcw size={13} /> History ({draftCount})
            </button>
          )}
          <button type="button" onClick={handleCopy} style={buttonStyle}>
            {copied ? <CheckCircle2 size={13} /> : <Copy size={13} />}
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>
      </div>
      {copyFailed && (
        <p role="alert">Could not copy. Select the narrative text and copy it manually.</p>
      )}
    </div>
  );
}
