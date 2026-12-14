import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { FONT } from './constants';
import { actionButtonStyle, PANEL_STYLE } from './actionButtonStyle';

interface EmbedPanelProps {
  /** The iframe snippet, built by `buildVolunteerEmbedSnippet`. */
  snippet: string;
}

/**
 * The paste-into-your-own-site snippet.
 *
 * Read-only textarea rather than a styled `<pre>`: someone who wants this is
 * about to select all of it and hand it to a web person, and a textarea makes
 * that work with the keyboard as well as the button.
 */
export function EmbedPanel({ snippet }: EmbedPanelProps) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard?.writeText(snippet).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div style={PANEL_STYLE}>
      <p
        style={{
          margin: '0 0 0.6rem',
          fontSize: '0.8rem',
          color: 'var(--ml-color-text-muted, #666)',
          fontFamily: FONT,
          lineHeight: 1.6,
        }}
      >
        Paste this into a page on your own website. It shows your open volunteer roles inline, and
        it stays current on its own.
      </p>
      <textarea
        readOnly
        value={snippet}
        rows={5}
        aria-label="Volunteer page embed code"
        style={{
          width: '100%',
          boxSizing: 'border-box',
          padding: '0.7rem',
          border: '1px solid rgba(0,0,0,0.08)',
          borderRadius: '8px',
          background: 'var(--ml-color-surface-card)',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: '0.72rem',
          lineHeight: 1.6,
          color: '#333',
          resize: 'vertical',
        }}
      />
      <button type="button" onClick={copy} style={{ ...actionButtonStyle(), marginTop: '0.6rem' }}>
        {copied ? <Check size={13} /> : <Copy size={13} />}
        {copied ? 'Copied' : 'Copy embed code'}
      </button>
    </div>
  );
}

export default EmbedPanel;
