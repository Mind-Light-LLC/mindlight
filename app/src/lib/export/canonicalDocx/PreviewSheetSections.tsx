import type { CSSProperties } from 'react';
import { PACKET_NOT_RECORDED, type PacketPreviewSection } from '@lib/export/packetPdfBuilder';
import { DOCUMENT_PAPER } from '@lib/export/reportStandards';

export function downloadExportBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function PacketPreviewSections({
  sections,
  headingStyle,
}: {
  sections: readonly PacketPreviewSection[];
  headingStyle: CSSProperties;
}) {
  return (
    <div style={{ flex: 1, marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
      {sections.map((section) => (
        <div key={section.id}>
          <h3 style={headingStyle}>{section.heading}</h3>
          {section.rows && section.rows.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {section.rows.map((row) => (
                <div key={row.label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                    <span style={{ color: DOCUMENT_PAPER.ink }}>{row.label}</span>
                    <span
                      style={{
                        fontVariantNumeric: 'tabular-nums',
                        fontWeight: row.value === null ? 400 : 600,
                        color: row.value === null ? DOCUMENT_PAPER.caption : DOCUMENT_PAPER.ink,
                        textAlign: 'right',
                        flex: 'none',
                      }}
                    >
                      {row.value ?? PACKET_NOT_RECORDED}
                    </span>
                  </div>
                  {row.note && (
                    <div style={{ fontSize: '0.68rem', color: DOCUMENT_PAPER.caption }}>
                      {row.note}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : section.body ? (
            <p style={{ margin: 0, color: DOCUMENT_PAPER.ink }}>{section.body}</p>
          ) : section.emptyNote ? (
            <p style={{ margin: 0, color: DOCUMENT_PAPER.caption }}>{section.emptyNote}</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
