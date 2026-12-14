import { CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import { GoogleSheetFile, GoogleSheetsIcon } from './shared';

interface GoogleSheetsPanelProps {
  googleConnected: boolean;
  googleEmail: string | null;
  googleFiles: GoogleSheetFile[];
  googleLoading: boolean;
  onBrowseFiles: () => void;
  onConnect: () => void;
  onSelectFile: (file: GoogleSheetFile) => void;
  onUseFileUpload: () => void;
}

export function GoogleSheetsPanel({
  googleConnected,
  googleEmail,
  googleFiles,
  googleLoading,
  onBrowseFiles,
  onConnect,
  onSelectFile,
  onUseFileUpload,
}: GoogleSheetsPanelProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div
        style={{
          background: googleConnected
            ? 'linear-gradient(135deg, rgba(15,157,88,0.08), rgba(15,157,88,0.02))'
            : 'linear-gradient(135deg, rgba(15,157,88,0.05), rgba(15,157,88,0.01))',
          border: `1px solid ${googleConnected ? 'rgba(15,157,88,0.2)' : 'rgba(15,157,88,0.12)'}`,
          borderRadius: '14px',
          padding: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div
              style={{
                fontSize: '0.8rem',
                fontWeight: '900',
                color: 'var(--ml-brand-google-sheets, #0F9D58)',
                textTransform: 'uppercase',
                letterSpacing: '2px',
                marginBottom: '0.5rem',
              }}
            >
              {googleConnected ? 'CONNECTED' : 'GOOGLE WORKSPACE'}
            </div>
            <p
              style={{
                fontSize: '0.95rem',
                color: 'var(--ml-color-text-primary, #444)',
                margin: 0,
                lineHeight: '1.6',
                fontWeight: '500',
              }}
            >
              {googleConnected ? (
                <span>
                  Signed in as{' '}
                  <strong style={{ color: 'var(--ml-color-text-primary, #1a1a1a)' }}>
                    {googleEmail}
                  </strong>
                </span>
              ) : (
                <span>
                  Connect your Google account to browse spreadsheets -{' '}
                  <strong style={{ color: 'var(--ml-color-text-primary, #1a1a1a)' }}>
                    no file downloads needed.
                  </strong>
                </span>
              )}
            </p>
          </div>
          {googleConnected && (
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: 'var(--ml-brand-google-sheets, #0F9D58)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckCircle2 size={18} color="#fff" />
            </div>
          )}
        </div>
      </div>

      {!googleConnected ? (
        <button
          onClick={onConnect}
          disabled={googleLoading}
          style={{
            padding: '1rem',
            background: 'var(--ml-glass-surface-bg, #fff)',
            color: 'var(--ml-color-text-primary, #333)',
            border: '2px solid var(--ml-color-border-subtle, #e2e2e2)',
            borderRadius: '12px',
            fontWeight: '700',
            fontSize: '0.9rem',
            cursor: googleLoading ? 'wait' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.75rem',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(event) => {
            event.currentTarget.style.borderColor = 'var(--ml-brand-google-sheets, #0F9D58)';
            event.currentTarget.style.background = 'rgba(15,157,88,0.03)';
          }}
          onMouseLeave={(event) => {
            event.currentTarget.style.borderColor = 'var(--ml-color-border-subtle, #e2e2e2)';
            event.currentTarget.style.background = '#fff';
          }}
        >
          {googleLoading ? <Loader2 size={18} className="spin" /> : <GoogleSheetsIcon />}
          {googleLoading ? 'Connecting...' : 'Connect Google Workspace'}
        </button>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <button
            onClick={onBrowseFiles}
            disabled={googleLoading}
            style={{
              padding: '1rem',
              background: 'var(--ml-brand-google-sheets, #0F9D58)',
              color: '#fff',
              border: 'none',
              borderRadius: '12px',
              fontWeight: '700',
              fontSize: '0.9rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.75rem',
            }}
          >
            {googleLoading ? <Loader2 size={18} className="spin" /> : <GoogleSheetsIcon />}
            {googleLoading ? 'Loading...' : 'Browse My Spreadsheets'}
          </button>

          {googleFiles.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                maxHeight: '250px',
                overflowY: 'auto',
              }}
            >
              {googleFiles.map((file) => (
                <GoogleSheetFileButton key={file.id} file={file} onSelectFile={onSelectFile} />
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{ textAlign: 'center' }}>
        <p style={{ fontSize: '0.8rem', color: '#888', margin: 0 }}>
          Or{' '}
          <button
            onClick={onUseFileUpload}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--ml-accent-volunteers, #7c3aed)',
              fontWeight: '700',
              cursor: 'pointer',
              fontSize: '0.8rem',
            }}
          >
            upload a file
          </button>{' '}
          instead
        </p>
      </div>
    </div>
  );
}

interface GoogleSheetFileButtonProps {
  file: GoogleSheetFile;
  onSelectFile: (file: GoogleSheetFile) => void;
}

function GoogleSheetFileButton({ file, onSelectFile }: GoogleSheetFileButtonProps) {
  return (
    <button
      onClick={() => onSelectFile(file)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.75rem 1rem',
        background: 'var(--ml-glass-surface-bg, #fff)',
        border: '1px solid var(--ml-color-border-subtle, #eaeaea)',
        borderRadius: '10px',
        cursor: 'pointer',
        textAlign: 'left',
        width: '100%',
        transition: 'all 0.15s ease',
      }}
      onMouseEnter={(event) => {
        event.currentTarget.style.borderColor = 'var(--ml-brand-google-sheets, #0F9D58)';
        event.currentTarget.style.background = 'var(--ml-glass-surface-bg, #fafffe)';
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.borderColor = 'var(--ml-color-border-subtle, #eaeaea)';
        event.currentTarget.style.background = '#fff';
      }}
    >
      <GoogleSheetsIcon />
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <div
          style={{
            fontWeight: '600',
            fontSize: '0.85rem',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {file.name}
        </div>
        <div style={{ fontSize: '0.7rem', color: '#888' }}>
          Modified {new Date(file.modified).toLocaleDateString()}
        </div>
      </div>
      <ExternalLink size={14} color="var(--ml-color-border-subtle, #bbb)" />
    </button>
  );
}
