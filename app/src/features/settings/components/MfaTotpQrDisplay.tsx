import DOMPurify from 'dompurify';

export interface MfaTotpQrDisplayProps {
  qrCodeData: string | null;
}

/**
 * Renders Supabase TOTP QR output: data URL image, or inline SVG after sanitization (no raw HTML).
 */
export const MfaTotpQrDisplay = ({ qrCodeData }: MfaTotpQrDisplayProps) => {
  if (!qrCodeData) return null;

  if (qrCodeData.startsWith('data:image/')) {
    return (
      <img
        src={qrCodeData}
        alt="Authenticator QR Code"
        style={{
          width: '150px',
          height: '150px',
          margin: '0 auto 1.5rem',
          display: 'block',
        }}
      />
    );
  }

  const sanitized = DOMPurify.sanitize(qrCodeData, {
    USE_PROFILES: { svg: true, svgFilters: true },
  });

  return (
    <div
      // Safe: SVG-only after DOMPurify svg profile
      dangerouslySetInnerHTML={{ __html: sanitized }}
      style={{
        width: '150px',
        height: '150px',
        margin: '0 auto 1.5rem',
        display: 'flex',
        justifyContent: 'center',
      }}
    />
  );
};
