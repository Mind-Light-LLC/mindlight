import React, { useState } from 'react';
import { Eye, AlertTriangle, Loader2 } from 'lucide-react';
import { api } from '@api/client';
import { resolveNonprofitAssetUrl } from '@api';
import { safeExternalHref } from '@lib/url/safeExternalHref';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useAlertDialog } from '@components/ui/AlertDialog';
import { SettingsCtaButton } from '../components/settingsUi';
import { SettingsSection, SETTINGS_THEME as T } from '../shell';

const COMPLIANCE_DOC_ACCEPT =
  '.pdf,.docx,.doc,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*';

function resolveComplianceContentType(file: File): string {
  if (file.type && file.type.trim().length > 0) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return 'application/octet-stream';
}

const DOCS = [
  { key: '501c3', label: '501(c)(3) determination letter', column: 'compliance_501c3_url' },
  { key: 'fein', label: 'FEIN', column: 'compliance_fein_url' },
  { key: 'articles', label: 'Articles of incorporation', column: 'compliance_articles_url' },
  { key: '990', label: 'Form 990 (latest filing)', column: 'compliance_990_url' },
] as const;

type DocKey = (typeof DOCS)[number]['key'];

/**
 * Stored compliance URLs are public-form storage URLs from when the bucket
 * was public; the bucket is private now, so resolve to a signed URL on view.
 * Open the tab synchronously (popup blockers), sever window.opener, and
 * navigate only after confirming the target is an http(s) URL.
 */
const openSignedDoc = (href: string) => {
  const tab = window.open('about:blank', '_blank');
  if (tab) tab.opener = null;
  void resolveNonprofitAssetUrl(href)
    .then((signed) => {
      const candidate = signed ?? href;
      const safeTarget = safeExternalHref(candidate);
      if (!safeTarget) {
        tab?.close();
        return;
      }
      if (tab) {
        tab.opener = null;
        tab.location.replace(safeTarget);
      } else {
        window.open(safeTarget, '_blank', 'noopener,noreferrer');
      }
    })
    .catch(() => {
      tab?.close();
    });
};

export type ComplianceDocsSectionProps = {
  nonprofit: Record<string, unknown>;
};

const ComplianceRow: React.FC<{
  label: string;
  uploaded: boolean;
  href?: string;
  loading: boolean;
  isLast: boolean;
  onUpload: () => void;
}> = ({ label, uploaded, href, loading, isLast, onUpload }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0.85rem 1.25rem',
      borderBottom: isLast ? 'none' : `1px solid ${T.borderSubtle}`,
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', minWidth: 0 }}>
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: uploaded ? T.success : '#d97706',
          flexShrink: 0,
        }}
      />
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontSize: '0.85rem',
            fontWeight: 500,
            color: T.ink,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {label}
        </div>
        <div style={{ fontSize: '0.72rem', color: T.muted }}>
          {uploaded ? 'On file' : 'Not uploaded'}
        </div>
      </div>
    </div>
    <SettingsCtaButton
      type="button"
      variant="secondary"
      size="compact"
      onClick={uploaded ? () => href && openSignedDoc(href) : onUpload}
      disabled={loading}
      style={{ flexShrink: 0 }}
      icon={
        loading ? (
          <Loader2 size={13} className="animate-spin" aria-hidden />
        ) : uploaded ? (
          <Eye size={13} aria-hidden />
        ) : (
          <AlertTriangle size={13} aria-hidden />
        )
      }
    >
      {loading ? 'Uploading' : uploaded ? 'View' : 'Upload'}
    </SettingsCtaButton>
  </div>
);

export const ComplianceDocsSection: React.FC<ComplianceDocsSectionProps> = ({ nonprofit }) => {
  const { refreshWorkspace } = useWorkspace() as {
    refreshWorkspace?: (() => Promise<void> | void) | null;
  };
  const alertDialog = useAlertDialog();
  const [uploading, setUploading] = useState<DocKey | null>(null);
  const npId = typeof nonprofit.id === 'string' ? nonprofit.id : null;

  const handleUpload = async (key: DocKey, column: string, file: File | undefined) => {
    if (!file || !npId) return;
    setUploading(key);
    try {
      const path = `${npId}/compliance/${key}_${Date.now()}`;
      const { url, error: uploadError } = await api.upload('nonprofit-assets', path, file, {
        contentType: resolveComplianceContentType(file),
      });
      if (uploadError) throw uploadError;
      const { error: updateError } = await api.update('nonprofits', npId, { [column]: url });
      if (updateError) throw updateError;
      if (refreshWorkspace) await refreshWorkspace();
    } catch (error) {
      console.error('[Upload Error]', error);
      alertDialog({
        title: 'Upload failed',
        message: `Failed to upload document: ${(error as Error).message}`,
        variant: 'error',
      });
    } finally {
      setUploading(null);
    }
  };

  return (
    <SettingsSection
      title="Compliance documents"
      description="Stored securely for your workspace. Phil never reads raw uploaded files."
    >
      {DOCS.map((doc, index) => (
        <React.Fragment key={doc.key}>
          <input
            type="file"
            id={`upload-${doc.key}`}
            accept={COMPLIANCE_DOC_ACCEPT}
            style={{ display: 'none' }}
            onChange={(e) => handleUpload(doc.key, doc.column, e.target.files?.[0])}
          />
          <ComplianceRow
            label={doc.label}
            uploaded={Boolean(nonprofit[doc.column])}
            href={
              typeof nonprofit[doc.column] === 'string'
                ? (nonprofit[doc.column] as string)
                : undefined
            }
            loading={uploading === doc.key}
            isLast={index === DOCS.length - 1}
            onUpload={() => document.getElementById(`upload-${doc.key}`)?.click()}
          />
        </React.Fragment>
      ))}
    </SettingsSection>
  );
};
