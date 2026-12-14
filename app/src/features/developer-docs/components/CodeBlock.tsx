import React, { useEffect, useRef, useState } from 'react';
import { docs } from '../docsStyles';

type CodeBlockProps = {
  code: string;
  /** Short caption above the code, for example `Request` or `Response`. */
  label?: string;
};

type CopyState = 'idle' | 'copied' | 'failed';

const COPY_TEXT: Record<CopyState, string> = {
  idle: 'Copy',
  copied: 'Copied',
  failed: 'Copy failed',
};

/** A dark code block with a Copy button that writes the exact text to the clipboard. */
export function CodeBlock({ code, label }: CodeBlockProps) {
  const [state, setState] = useState<CopyState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(code);
      setState('copied');
    } catch {
      setState('failed');
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2000);
  };

  return (
    <div style={docs.codeBlock}>
      <div style={docs.codeHead}>
        <p style={docs.codeLabel}>{label ?? ''}</p>
        <button
          type="button"
          style={docs.copy}
          onClick={() => void copy()}
          aria-label={label ? `Copy ${label.toLowerCase()}` : 'Copy code'}
        >
          <span aria-live="polite">{COPY_TEXT[state]}</span>
        </button>
      </div>
      <pre style={docs.pre}>
        <code>{code}</code>
      </pre>
    </div>
  );
}

/** Inline code. */
export function Code({ children }: { children: React.ReactNode }) {
  return <code style={docs.code}>{children}</code>;
}
