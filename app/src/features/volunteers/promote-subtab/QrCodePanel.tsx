import { useCallback, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Download } from 'lucide-react';
import { FONT } from './constants';
import { actionButtonStyle, PANEL_STYLE } from './actionButtonStyle';

interface QrCodePanelProps {
  /** The absolute URL the code resolves to. */
  url: string;
  /** Used for the downloaded file name. */
  orgName?: string;
}

const SIZE = 176;

/**
 * A scannable QR for the volunteer page, downloadable as a PNG.
 *
 * `QRCodeCanvas` rather than `QRCodeSVG` for exactly one reason: a canvas can
 * be handed to `toDataURL`, so the download is a real PNG a print shop accepts
 * instead of an SVG a flyer template will refuse. `qrcode.react` is already a
 * dependency (ticket seats and the door scanner card use it), so this adds
 * none.
 */
export function QrCodePanel({ url, orgName }: QrCodePanelProps) {
  const holder = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  const download = useCallback(() => {
    const canvas = holder.current?.querySelector('canvas');
    if (!canvas) {
      setFailed(true);
      return;
    }
    try {
      const link = document.createElement('a');
      const slug = (orgName || 'volunteer').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      link.download = `${slug}-volunteer-qr.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch {
      // A tainted canvas is the only realistic failure and it is not worth an
      // alert dialog. Say so next to the code; the QR itself still scans.
      setFailed(true);
    }
  }, [orgName]);

  return (
    <div style={PANEL_STYLE}>
      <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <div
          ref={holder}
          style={{
            background: 'var(--ml-color-surface-card)',
            padding: '0.6rem',
            borderRadius: '10px',
          }}
        >
          <QRCodeCanvas value={url} size={SIZE} includeMargin={false} level="M" />
        </div>
        <div style={{ flex: 1, minWidth: '220px' }}>
          <p
            style={{
              margin: 0,
              fontSize: '0.8rem',
              color: 'var(--ml-color-text-muted, #666)',
              fontFamily: FONT,
              lineHeight: 1.6,
            }}
          >
            Point a phone camera at this to open your volunteer page. Print it on a flyer, a table
            card, or a slide at an event.
          </p>
          <button
            type="button"
            onClick={download}
            style={{ ...actionButtonStyle(), marginTop: '0.75rem' }}
          >
            <Download size={14} /> Download PNG
          </button>
          {failed && (
            <p
              style={{
                margin: '0.5rem 0 0',
                fontSize: '0.75rem',
                color: 'var(--ml-color-warning)',
              }}
            >
              This browser would not export the image. The code above still scans, so a screenshot
              works.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default QrCodePanel;
