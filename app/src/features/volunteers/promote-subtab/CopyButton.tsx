import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { FONT } from './constants';
import type { CopyButtonProps } from './types';

const CopyButton = ({ text }: CopyButtonProps) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={handleCopy}
      style={{
        padding: '0.45rem 0.9rem',
        background: copied ? 'rgba(16,185,129,0.1)' : 'var(--ml-glass-surface-bg, #fff)',
        color: copied ? 'var(--ml-color-success, #10b981)' : 'var(--ml-color-text-muted, #555)',
        border: `1px solid ${copied ? 'rgba(16,185,129,0.2)' : 'rgba(0,0,0,0.08)'}`,
        borderRadius: '8px',
        fontSize: '0.75rem',
        fontWeight: '700',
        cursor: 'pointer',
        fontFamily: FONT,
        display: 'flex',
        alignItems: 'center',
        gap: '0.35rem',
        transition: 'all 0.2s ease',
      }}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
      {copied ? 'Copied!' : 'Copy Link'}
    </button>
  );
};

export default CopyButton;
