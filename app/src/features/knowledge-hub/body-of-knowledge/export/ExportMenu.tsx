/**
 * Body of Knowledge export menu: the human-readable exports (Markdown, PDF)
 * plus the JSON-LD data bundle. Disabled while the section model is loading.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileCode2, FileText } from 'lucide-react';

import { radius, typography } from '@styles/tokens';
import { HUB_TOKENS } from '../../knowledgeHubTokens';

export interface ExportMenuProps {
  disabled: boolean;
  onExportMarkdown: () => void;
  onExportPdf: () => void;
  onExportJsonLd: () => void;
}

const ENTRIES = [
  { key: 'markdown', label: 'Markdown (.md)', icon: FileText },
  { key: 'pdf', label: 'PDF (.pdf)', icon: FileText },
  { key: 'jsonld', label: 'Data bundle (JSON-LD)', icon: FileCode2 },
] as const;

type EntryKey = (typeof ENTRIES)[number]['key'];

export function ExportMenu({
  disabled,
  onExportMarkdown,
  onExportPdf,
  onExportJsonLd,
}: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handlers: Record<EntryKey, () => void> = {
    markdown: onExportMarkdown,
    pdf: onExportPdf,
    jsonld: onExportJsonLd,
  };

  return (
    <div ref={rootRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          padding: '0.45rem 0.8rem',
          borderRadius: radius.pill,
          border: `1px solid ${HUB_TOKENS.borderSubtle}`,
          background: HUB_TOKENS.goldSoft,
          color: HUB_TOKENS.gold,
          fontFamily: typography.family,
          fontSize: typography.xs,
          fontWeight: typography.bold,
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <Download size={13} aria-hidden />
        Export
        <ChevronDown size={12} aria-hidden />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="Export formats"
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 4px)',
            zIndex: 20,
            minWidth: '220px',
            background: HUB_TOKENS.card,
            border: `1px solid ${HUB_TOKENS.borderSubtle}`,
            borderRadius: radius.xl,
            boxShadow: '0 12px 32px rgba(26, 26, 23, 0.14)',
            padding: '0.35rem',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          {ENTRIES.map((entry) => {
            const Icon = entry.icon;
            return (
              <button
                key={entry.key}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  handlers[entry.key]();
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  width: '100%',
                  padding: '0.5rem 0.65rem',
                  border: 'none',
                  borderRadius: radius.lg,
                  background: 'transparent',
                  color: HUB_TOKENS.ink,
                  fontFamily: typography.family,
                  fontSize: typography.sm,
                  fontWeight: typography.semibold,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <Icon size={14} aria-hidden style={{ color: HUB_TOKENS.gold }} />
                {entry.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
