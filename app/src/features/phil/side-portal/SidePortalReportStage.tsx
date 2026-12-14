/**
 * Live branded report editing stage for SidePortalLiveDraftView (donor_brief
 * and report documents): single-line style bar, branded paper canvas with logo
 * & drag-and-drop images, glowing voice/text wave edit bar, and direct export.
 * No em dashes.
 */
import React from 'react';
import { Copy, Download, Sparkles } from 'lucide-react';
import { SidePortalDocStyleBar } from './SidePortalDocStyleBar';
import { SidePortalLiveDocCanvas } from './SidePortalLiveDocCanvas';
import { liveDraftChipBtnStyle } from './SidePortalLiveDraftEditorFields';
import { SidePortalWaveEditBar } from './SidePortalWaveEditBar';
import {
  exportSidePortalDocCSV,
  exportSidePortalDocPDF,
  exportSidePortalDocWord,
} from './sidePortalDocExport';
import type { SidePortalDocImage, SidePortalDocStyle } from './sidePortalDocStyle';
import { sidePortalStyles } from './sidePortalStyles';

export interface SidePortalReportStageProps {
  orgName: string;
  title: string;
  body: string;
  bodyLabel?: string;
  style: SidePortalDocStyle;
  images: readonly SidePortalDocImage[];
  citations: readonly string[];
  isStreaming: boolean;
  stepLabel: string | null;
  statusNote: string | null;
  copiedBrief: boolean;
  copyError: string | null;
  onRedraft: () => void;
  onApplyPhilEdit: (instruction: string) => void;
  onChangeColor: (hex: string) => void;
  onChangeFont: (fontFamily: string) => void;
  onUploadLogo: (file: File) => void;
  onUploadImage: (file: File) => void;
  onRemoveImage: (id: string) => void;
  onMatchReportFile: (file: File) => void;
  onBodyChange: (next: string) => void;
  onCopyBrief: () => void;
  onTurnIntoNote: () => void;
}

export function SidePortalReportStage({
  orgName,
  title,
  body,
  bodyLabel,
  style,
  images,
  citations,
  isStreaming,
  stepLabel,
  statusNote,
  copiedBrief,
  copyError,
  onRedraft,
  onApplyPhilEdit,
  onChangeColor,
  onChangeFont,
  onUploadLogo,
  onUploadImage,
  onRemoveImage,
  onMatchReportFile,
  onBodyChange,
  onCopyBrief,
  onTurnIntoNote,
}: SidePortalReportStageProps) {
  const exportInput = { orgName, title, body, style, images, citations };

  return (
    <>
      {isStreaming ? (
        <div
          role="status"
          data-testid="side-portal-stream-status"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '7px',
            fontSize: '12px',
            fontWeight: 600,
            color: 'var(--ml-color-text-muted)',
          }}
        >
          <Sparkles size={13} aria-hidden="true" style={{ color: 'var(--ml-color-accent-gold)' }} />
          <span>{stepLabel || 'Phil is updating your report...'}</span>
        </div>
      ) : statusNote ? (
        <div
          role="status"
          data-testid="side-portal-fallback-status"
          style={{ fontSize: '11.5px', color: 'var(--ml-color-text-muted)' }}
        >
          {statusNote}
        </div>
      ) : null}

      <SidePortalDocStyleBar
        style={style}
        isStreaming={isStreaming}
        onRedraft={onRedraft}
        onChangeColor={onChangeColor}
        onChangeFont={onChangeFont}
        onUploadImage={onUploadImage}
        onMatchReportFile={onMatchReportFile}
      />

      <SidePortalLiveDocCanvas
        orgName={orgName}
        title={title}
        body={body}
        bodyLabel={bodyLabel}
        style={style}
        images={images}
        citations={citations}
        isStreaming={isStreaming}
        onBodyChange={onBodyChange}
        onUploadLogo={onUploadLogo}
        onDropImageFile={onUploadImage}
        onRemoveImage={onRemoveImage}
      />

      <SidePortalWaveEditBar isStreaming={isStreaming} onApplyInstruction={onApplyPhilEdit} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            data-testid="side-portal-copy-brief"
            onClick={onCopyBrief}
            style={{ ...liveDraftChipBtnStyle, minHeight: 34 }}
          >
            <Copy size={12} aria-hidden="true" />
            <span>{copiedBrief ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            data-testid="side-portal-turn-into-note"
            onClick={onTurnIntoNote}
            style={{ ...liveDraftChipBtnStyle, minHeight: 34 }}
          >
            Personal Note
          </button>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              data-testid="side-portal-export-docx"
              onClick={() => exportSidePortalDocWord(exportInput)}
              style={{ ...liveDraftChipBtnStyle, minHeight: 34 }}
            >
              DOCX
            </button>
            <button
              type="button"
              data-testid="side-portal-export-csv"
              onClick={() => exportSidePortalDocCSV(exportInput)}
              style={{ ...liveDraftChipBtnStyle, minHeight: 34 }}
            >
              CSV
            </button>
            <button
              type="button"
              data-testid="side-portal-export-pdf"
              onClick={() => {
                void exportSidePortalDocPDF(exportInput);
              }}
              style={{ ...sidePortalStyles.primaryActionBtn, minHeight: 34, padding: '0 13px' }}
            >
              <Download size={12} aria-hidden="true" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>
        {copyError ? (
          <div role="alert" style={{ fontSize: '12px', color: 'var(--ml-color-danger-ink)' }}>
            {copyError}
          </div>
        ) : null}
      </div>
    </>
  );
}
