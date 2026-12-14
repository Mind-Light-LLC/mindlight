import React, { useCallback, useMemo, useRef, useState } from 'react';
import { integrationsApi } from '@api';
import type { ConnectorCustodyMode } from '@api/domains/integrations';
import { CONNECTORS, type ConnectorSpec } from '@config/integrations/catalog';
import { PHIL_OPEN_FILE_UPLOAD_EVENT, type PhilOpenFileUploadDetail } from '@features/phil';
import { parseCsvRecordCells, runChunkedCsvPort, scanCsvRecordSpans } from '../chunkedCsvPort';
import { resolveLauncherDefaultCustody } from './useConnectLauncher';

export interface MappingRuleRow {
  sourceHeader: string;
  canonicalField: string;
}

export interface IntakePreviewState {
  fileName: string;
  csvText: string;
  headers: string[];
  rowCount: number;
  provenance: string;
  profileLabel: string | null;
  requiresHumanConfirmation: boolean;
  rules: MappingRuleRow[];
  unmappedHeaders: string[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function extractPreviewRules(data: Record<string, unknown>, headers: string[]): MappingRuleRow[] {
  const proposed = isRecord(data.proposedProfile) ? data.proposedProfile : null;
  const rawList = Array.isArray(proposed?.rules)
    ? proposed.rules
    : Array.isArray(data.mappings)
      ? data.mappings
      : [];
  const parsed = rawList
    .filter(isRecord)
    .map((r) => ({
      sourceHeader: typeof r.sourceHeader === 'string' ? r.sourceHeader : '',
      canonicalField: typeof r.canonicalField === 'string' ? r.canonicalField : '',
    }))
    .filter((r) => r.sourceHeader.length > 0 && r.canonicalField.length > 0);
  if (parsed.length > 0) return parsed;
  return headers.slice(0, 8).map((h) => ({ sourceHeader: h, canonicalField: '' }));
}

export function useInlineCatalogIntake(params: {
  provider: string;
  nonprofitId?: string | null;
  custody?: ConnectorCustodyMode;
  onConnected: (syncSummary: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const { provider, nonprofitId, custody, onConnected, onCancel } = params;
  const normKey = provider.trim().toLowerCase();
  const spec: ConnectorSpec = useMemo(
    () =>
      CONNECTORS.find((c) => c.key === normKey) ?? {
        key: normKey,
        name: normKey.charAt(0).toUpperCase() + normKey.slice(1),
        type: 'files',
        status: 'live',
        connect: 'import',
        auth: 'deep_link',
        direction: 'inbound',
        syncs: 'Contacts, transactions, grants, or workspace records',
        add: 'Export a CSV from your account and drop it below to review and import.',
        color: '#5c4b23',
        abbr: normKey.slice(0, 2).toUpperCase() || 'ML',
      },
    [normKey],
  );

  const [selectedCustody, setSelectedCustody] = useState<ConnectorCustodyMode>(
    () => custody ?? resolveLauncherDefaultCustody(normKey),
  );
  const [preview, setPreview] = useState<IntakePreviewState | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (!nonprofitId || nonprofitId === 'unclaimed-user-dashboard') {
        setErrorMessage('Register or claim your workspace before importing external exports.');
        return;
      }

      setLoadingPreview(true);
      setErrorMessage(null);
      try {
        const csvText = await file.text();
        const spans = scanCsvRecordSpans(csvText);
        const headers =
          spans.headerStart !== -1
            ? parseCsvRecordCells(csvText, spans.headerStart, spans.headerEnd).filter(Boolean)
            : [];
        if (headers.length === 0 || spans.rowCount === 0) {
          throw new Error(`No data rows found in ${file.name}. Check that it is a non-empty CSV.`);
        }

        const sampleRows: Array<Record<string, unknown>> = [];
        for (let r = 0; r < Math.min(3, spans.rowCount); r += 1) {
          const cells = parseCsvRecordCells(csvText, spans.rowStarts[r], spans.rowEnds[r]);
          const rec: Record<string, unknown> = {};
          headers.forEach((h, idx) => {
            rec[h] = cells[idx] ?? '';
          });
          sampleRows.push(rec);
        }

        const res = await integrationsApi.previewModelIntake({
          nonprofitId,
          headers,
          rows: sampleRows,
          profileKey: normKey,
        });
        if (res.error) {
          throw new Error(typeof res.error === 'string' ? res.error : 'Could not preview CSV.');
        }
        const data = isRecord(res.data) ? res.data : {};
        const rules = extractPreviewRules(data, headers);
        const unmappedHeaders = Array.isArray(data.unmappedHeaders)
          ? data.unmappedHeaders.filter((h): h is string => typeof h === 'string')
          : [];
        setPreview({
          fileName: file.name,
          csvText,
          headers,
          rowCount: spans.rowCount,
          provenance:
            typeof data.provenance === 'string' && data.provenance
              ? data.provenance
              : 'header_inference',
          profileLabel: typeof data.profileLabel === 'string' ? data.profileLabel : null,
          requiresHumanConfirmation: data.requiresHumanConfirmation !== false,
          rules,
          unmappedHeaders,
        });
      } catch (err) {
        setPreview(null);
        setErrorMessage(err instanceof Error ? err.message : 'Could not read CSV export.');
      } finally {
        setLoadingPreview(false);
      }
    },
    [nonprofitId, normKey],
  );

  const handleRuleChange = useCallback((idx: number, nextField: string) => {
    setPreview((prev) => {
      if (!prev) return null;
      const rules = prev.rules.map((r, i) => (i === idx ? { ...r, canonicalField: nextField } : r));
      return { ...prev, rules };
    });
  }, []);

  const handleConfirmImport = useCallback(async () => {
    if (!preview || !nonprofitId || committing) return;
    setCommitting(true);
    setErrorMessage(null);
    try {
      const cleanRules = preview.rules
        .map((r) => ({
          sourceHeader: r.sourceHeader.trim(),
          canonicalField: r.canonicalField.trim(),
        }))
        .filter((r) => r.sourceHeader.length > 0 && r.canonicalField.length > 0);

      const portResult = await runChunkedCsvPort({
        nonprofitId,
        provider: normKey,
        providerName: spec.name,
        csvText: preview.csvText,
        custody: selectedCustody,
        commitBatch: (batchParams) =>
          integrationsApi.commitCanonicalIntake({
            ...batchParams,
            ...(cleanRules.length > 0 ? { profile: { rules: cleanRules } } : {}),
          }),
      });

      onConnected({
        providerName: spec.name,
        synced: portResult.counts,
        syncRunId: portResult.syncRunId,
        quarantinedCount: portResult.quarantinedCount,
        ...(portResult.persisted === false
          ? { persisted: false, persistedRowCount: 0, status: 'validated_preview_only' }
          : {}),
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : `Could not import ${spec.name} export.`);
    } finally {
      setCommitting(false);
    }
  }, [committing, nonprofitId, normKey, onConnected, preview, selectedCustody, spec.name]);

  const handleOpenDocumentUpload = useCallback(() => {
    onCancel();
    const detail: PhilOpenFileUploadDetail = { scope: 'knowledge', accept: null };
    window.dispatchEvent(new CustomEvent(PHIL_OPEN_FILE_UPLOAD_EVENT, { detail }));
  }, [onCancel]);

  return {
    spec,
    selectedCustody,
    setSelectedCustody,
    preview,
    loadingPreview,
    committing,
    errorMessage,
    fileInputRef,
    handleFileSelected,
    handleRuleChange,
    handleConfirmImport,
    handleOpenDocumentUpload,
  };
}
