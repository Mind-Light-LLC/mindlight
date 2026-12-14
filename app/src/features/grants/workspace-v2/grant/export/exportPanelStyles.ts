import React from 'react';
import { documentExportApi } from '@api';
import { downloadExportBlob, type CanonicalDocxDocument } from '@lib/export/canonicalDocx';
import { GRANT_WORKSPACE_TOKENS as T, grantsGlass } from '../../grantWorkspaceTokens';
import { EXPORT_EXT } from './exportPipeline';

export interface TypesetPacketReceipt {
  readonly pageCount: number;
  readonly sha256: string;
}

export async function invokeAndDownloadTypesetPacket(params: {
  nonprofitId: string | null | undefined;
  safeName: string;
  document: CanonicalDocxDocument;
  pageSize: 'letter' | 'a4';
  documentChecklist: unknown;
}): Promise<{ receipt: TypesetPacketReceipt | null; errorMessage: string | null }> {
  const cleanOrgId = params.nonprofitId?.trim() || '';
  if (!cleanOrgId) {
    return {
      receipt: null,
      errorMessage: 'Select an active nonprofit workspace to render a typeset PDF packet.',
    };
  }
  try {
    const document = documentExportApi.toDocumentExportPayloadFromDocx(params.document, {
      pageSize: params.pageSize,
    });
    const attachments = documentExportApi.extractChecklistStoragePdfAttachments(
      params.documentChecklist,
    );
    const { data, error } = await documentExportApi.exportTypesetPdfDocument({
      nonprofitId: cleanOrgId,
      document,
      attachments,
    });
    if (error || !data) {
      return {
        receipt: null,
        errorMessage: error?.message ?? 'Could not render typeset PDF packet right now.',
      };
    }
    downloadExportBlob(data.pdfBlob, `${params.safeName}-packet.${EXPORT_EXT.pdf}`);
    return {
      receipt: { pageCount: data.pageCount, sha256: data.contentSha256 },
      errorMessage: null,
    };
  } catch (err) {
    return {
      receipt: null,
      errorMessage:
        err instanceof Error ? err.message : 'Could not render typeset PDF packet right now.',
    };
  }
}

export const exportButtonStyle: React.CSSProperties = {
  background: T.goldSoft,
  color: T.gold,
  border: `1px solid ${T.gold}`,
  borderRadius: '0.5rem',
  padding: '0.45rem 0.9rem',
  fontSize: '0.8rem',
  fontWeight: 600,
  cursor: 'pointer',
};

export const exportSecondaryButtonStyle: React.CSSProperties = {
  ...exportButtonStyle,
  background: T.card,
  color: T.ink,
  borderColor: T.borderStrong,
};

export const exportPanelStyle: React.CSSProperties = {
  ...grantsGlass('surface'),
  borderRadius: 18,
  padding: 18,
  fontFamily: T.font,
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
};

export const exportRowStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '150px minmax(0, 1fr) auto',
  gap: 12,
  alignItems: 'center',
  padding: '10px 4px',
  borderBottom: `1px solid ${T.borderSubtle}`,
  fontSize: 13,
};

export const exportHeaderRowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  gap: 8,
  flexWrap: 'wrap',
};

export const exportEyebrowStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: T.muted,
};
