/**
 * Single-line report formatting and re-draft toolbar for SidePortalLiveDraftView.
 * Contains only: Re-draft | brand color swatches + custom picker | any-font
 * selector | + Image | Match report. Zero wrapping, zero fluff. No em dashes.
 */
import React, { useRef } from 'react';
import { ImagePlus, RefreshCw, Upload } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import {
  SIDE_PORTAL_BRAND_SWATCHES,
  SIDE_PORTAL_FONT_OPTIONS,
  type SidePortalDocStyle,
} from './sidePortalDocStyle';

export interface SidePortalDocStyleBarProps {
  style: SidePortalDocStyle;
  isStreaming: boolean;
  onRedraft: () => void;
  onChangeColor: (hex: string) => void;
  onChangeFont: (fontFamily: string) => void;
  onUploadImage: (file: File) => void;
  onMatchReportFile: (file: File) => void;
}

export function SidePortalDocStyleBar({
  style,
  isStreaming,
  onRedraft,
  onChangeColor,
  onChangeFont,
  onUploadImage,
  onMatchReportFile,
}: SidePortalDocStyleBarProps) {
  const colorInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const matchInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div
      data-testid="side-portal-doc-style-bar"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '6px',
        padding: '6px 8px',
        borderRadius: '11px',
        border: '1px solid var(--ml-color-border-subtle)',
        background: 'var(--ml-color-bg-surface)',
        overflowX: 'auto',
        flexWrap: 'nowrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
        <button
          type="button"
          data-testid="side-portal-redraft-btn"
          disabled={isStreaming}
          onClick={onRedraft}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 9px',
            borderRadius: '999px',
            border: '1px solid var(--ml-color-border-subtle)',
            background: 'var(--ml-color-bg-elevated)',
            color: 'var(--ml-color-text-primary)',
            fontSize: '11px',
            fontWeight: 700,
            cursor: isStreaming ? 'default' : 'pointer',
            opacity: isStreaming ? 0.6 : 1,
            whiteSpace: 'nowrap',
          }}
        >
          <RefreshCw size={11} aria-hidden="true" />
          <span>Re-draft</span>
        </button>

        <span
          aria-hidden="true"
          style={{ width: '1px', height: '14px', background: 'var(--ml-color-border-subtle)' }}
        />

        {SIDE_PORTAL_BRAND_SWATCHES.map((hex) => {
          const active = style.primaryColor.toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={hex}
              type="button"
              aria-label={`Set brand color ${hex}`}
              onClick={() => onChangeColor(hex)}
              style={{
                width: '16px',
                height: '16px',
                borderRadius: '999px',
                background: hex,
                border: '1.5px solid rgba(0, 0, 0, 0.14)',
                outline: active ? `2px solid ${hex}` : 'none',
                outlineOffset: '1.5px',
                cursor: 'pointer',
                padding: 0,
                flexShrink: 0,
              }}
            />
          );
        })}

        <button
          type="button"
          aria-label="Custom brand color"
          title="Pick custom brand color"
          onClick={() => colorInputRef.current?.click()}
          style={{
            width: '17px',
            height: '17px',
            borderRadius: '999px',
            border: '1px solid var(--ml-color-border-subtle)',
            background: 'var(--ml-color-bg-elevated)',
            color: 'var(--ml-color-text-muted)',
            fontSize: '11px',
            fontWeight: 700,
            lineHeight: 1,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            padding: 0,
            flexShrink: 0,
          }}
        >
          +
        </button>
        <input
          ref={colorInputRef}
          type="color"
          aria-label="Custom brand color picker"
          value={style.primaryColor}
          onChange={(e) => onChangeColor(e.target.value)}
          style={{ position: 'absolute', width: 0, height: 0, opacity: 0, pointerEvents: 'none' }}
        />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
        <div data-testid="side-portal-font-select" style={{ minWidth: '116px' }}>
          <CustomSelect
            variant="inline"
            aria-label="Document font family"
            value={style.fontFamily}
            onChange={(e) => onChangeFont(e.target.value)}
            options={SIDE_PORTAL_FONT_OPTIONS.map((opt) => ({
              label: `Aa ${opt.label}`,
              value: opt.value,
            }))}
            style={{ fontSize: '10.5px', fontWeight: 600, padding: '2px 7px' }}
          />
        </div>

        <button
          type="button"
          data-testid="side-portal-add-image-btn"
          onClick={() => imageInputRef.current?.click()}
          style={compactBtnStyle(false, style.primaryColor)}
        >
          <ImagePlus size={11} aria-hidden="true" />
          <span>Image</span>
        </button>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          aria-label="Add image to report"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadImage(file);
            e.target.value = '';
          }}
          style={{ display: 'none' }}
        />

        <button
          type="button"
          data-testid="side-portal-match-report-btn"
          onClick={() => matchInputRef.current?.click()}
          style={compactBtnStyle(true, style.primaryColor)}
          title="Upload a previous PDF or DOCX report to match its brand style"
        >
          <Upload size={11} aria-hidden="true" />
          <span>Match report</span>
        </button>
        <input
          ref={matchInputRef}
          type="file"
          accept=".pdf,.docx,.doc,.html,.txt"
          aria-label="Upload past report to match style"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onMatchReportFile(file);
            e.target.value = '';
          }}
          style={{ display: 'none' }}
        />
      </div>
    </div>
  );
}

const compactBtnStyle = (accent: boolean, primaryHex: string): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  padding: '4px 8px',
  borderRadius: '999px',
  border: accent ? `1px solid ${primaryHex}` : '1px solid var(--ml-color-border-subtle)',
  background: accent
    ? `color-mix(in srgb, ${primaryHex} 10%, transparent)`
    : 'var(--ml-color-bg-elevated)',
  color: accent ? primaryHex : 'var(--ml-color-text-primary)',
  fontSize: '10.5px',
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});
