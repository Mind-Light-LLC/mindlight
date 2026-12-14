import React, { useState, useRef, useMemo } from 'react';
import { X } from 'lucide-react';
import Papa from 'papaparse';
import { api } from '@api';
import { Modal } from '@components/ui/Modal';

import type { DonorImportMapping } from './donor-importer/types';
import { previewImport } from './donor-importer/contactResolver';
import { buildImportPlan } from './donor-importer/importPlan';
import { padRowsToHeaders } from './donor-importer/rowMapper';
import { buildReconciliation } from './donor-importer/importReconciliation';
import {
  describeMapping,
  proposeMapping,
  type MappingProposal,
} from './donor-importer/mappingEngine';
import {
  detectDonorCsvPreset,
  prepareMultiSourceDataset,
  type DonorCsvPresetId,
  type StagedCsvSourceFile,
} from './donor-importer/multiSourcePresets';
import { MultiSourcePresetBanner } from './donor-importer/MultiSourcePresetBanner';
import { useCrmSync } from './donor-importer/useCrmSync';
import { ImportModeTabs } from './donor-importer/ImportModeTabs';
import { CsvDropzone, DONOR_SHEET_ACCEPT } from './donor-importer/CsvDropzone';
import { CrmConnectPanel } from './donor-importer/CrmConnectPanel';
import { CrmSyncResult } from './donor-importer/CrmSyncResult';
import { CsvMappingForm } from './donor-importer/CsvMappingForm';
import { ImportReviewPanel } from './donor-importer/ImportReviewPanel';
import { ImportResult } from './donor-importer/ImportResult';

export const CSV_IMPORT_BATCH_SIZE = 200;

export interface DonorImporterProps {
  isOpen: boolean;
  onClose: () => void;
  nonprofitId?: string | null;
  onTotalImported?: () => void;
  onNavigateToIntegrations?: () => void;
}

const ImporterHeader = ({ onClose }: { onClose: () => void }) => (
  <>
    <button
      type="button"
      onClick={onClose}
      aria-label="Close importer"
      style={{
        position: 'absolute',
        top: '1.5rem',
        right: '1.5rem',
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        color: 'var(--ml-color-text-muted)',
      }}
    >
      <X size={24} />
    </button>
    <div style={{ marginBottom: '1.5rem' }}>
      <h2
        style={{
          fontSize: '1.75rem',
          fontWeight: 900,
          margin: '0 0 0.4rem 0',
          color: 'var(--ml-color-text-primary)',
          letterSpacing: '-0.5px',
        }}
      >
        Import Donor List
      </h2>
      <p
        style={{
          fontSize: '0.92rem',
          color: 'var(--ml-color-text-muted)',
          margin: 0,
          fontWeight: 500,
        }}
      >
        Upload Keela, Paybee gala, corporate match, or standard CSV exports into one clean record.
      </p>
    </div>
  </>
);

const DonorImporter: React.FC<DonorImporterProps> = ({
  isOpen,
  onClose,
  nonprofitId,
  onTotalImported,
  onNavigateToIntegrations,
}) => {
  const [importMode, setImportMode] = useState<'csv' | 'crm'>('csv');
  const [file, setFile] = useState<File | null>(null);
  const [sources, setSources] = useState<StagedCsvSourceFile[]>([]);
  const sourcesRef = useRef<StagedCsvSourceFile[]>([]);
  const [activePreset, setActivePreset] = useState<DonorCsvPresetId>('generic');
  const [parsing, setParsing] = useState(false);
  const [data, setData] = useState<Array<Record<string, unknown>> | null>(null);
  const [mapping, setMapping] = useState<DonorImportMapping>({});
  const [proposal, setProposal] = useState<MappingProposal | null>(null);
  const [stage, setStage] = useState<'map' | 'review'>('map');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ donors: number; gifts: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const addSourceRef = useRef<HTMLInputElement | null>(null);

  const { sfConnected, syncing, syncResult, runSync } = useCrmSync({
    isOpen,
    nonprofitId: nonprofitId ?? undefined,
    onSynced: onTotalImported,
    onError: setError,
  });

  const preparedSummary = useMemo(
    () => (sources.length > 0 ? prepareMultiSourceDataset(sources, mapping).summary : null),
    [sources, mapping],
  );

  const review = useMemo(() => {
    if (!data || !mapping.amount) return null;
    const headers = Object.keys(data[0]).filter((h) => h !== '__source_preset');
    const described = describeMapping(mapping, headers, data, proposal ?? undefined);
    const plan = buildImportPlan(data, mapping, { currentYear: new Date().getFullYear() });
    return {
      plan,
      described,
      reconciliation: buildReconciliation(plan, described),
      preview: previewImport(plan.writableRows, plan.donors),
    };
  }, [data, mapping, proposal]);

  if (!isOpen) return null;

  const applySources = (nextSources: StagedCsvSourceFile[], nextPreset: DonorCsvPresetId) => {
    sourcesRef.current = nextSources;
    const prepared = prepareMultiSourceDataset(nextSources);
    setSources(nextSources);
    setActivePreset(nextPreset);
    setData(prepared.cleanedRows);
    setProposal(proposeMapping(prepared.mergedHeaders, prepared.cleanedRows));
    setMapping(prepared.mapping);
    setStage('map');
  };

  const parseCsvIntoSource = (selectedFile: File, append: boolean, csvOverride?: string) => {
    setParsing(true);
    setError(null);
    if (
      csvOverride === undefined &&
      !/\.csv$/i.test(selectedFile.name) &&
      (/\.xlsx?$/i.test(selectedFile.name) || /excel|spreadsheetml/i.test(selectedFile.type))
    ) {
      // eslint-disable-next-line no-restricted-syntax -- Lazy-load workbookReader out of the eager overview.js bundle.
      void import('./donor-importer/workbookReader')
        .then((m) => m.readWorkbookFirstSheetCsv(selectedFile))
        .then((csv) => parseCsvIntoSource(selectedFile, append, csv))
        .catch((err: unknown) => {
          setParsing(false);
          setError('Failed to parse file: ' + ((err as Error)?.message || 'Invalid workbook'));
        });
      return;
    }
    Papa.parse<Record<string, unknown>>(csvOverride ?? selectedFile, {
      header: true,
      skipEmptyLines: false,
      complete: (results) => {
        setParsing(false);
        const headers = results.meta.fields ?? [];
        const rows = padRowsToHeaders(results.data, headers);
        if (headers.length === 0 || rows.length === 0) {
          setError('No data found in the file.');
          return;
        }
        const detected = detectDonorCsvPreset(headers);
        const entry: StagedCsvSourceFile = {
          fileName: selectedFile.name,
          preset: detected,
          headers,
          rows,
        };
        if (!append) setFile(selectedFile);
        applySources(append ? [...sourcesRef.current, entry] : [entry], detected);
      },
      error: (err: Error) => {
        setParsing(false);
        setError('Failed to parse file: ' + err.message);
      },
    });
  };

  const handleReview = () => {
    if (!data || !mapping.amount) {
      setError("Please map the 'Amount' field at minimum.");
      return;
    }
    setError(null);
    setStage('review');
  };

  const handleImport = async () => {
    if (!review) {
      setError("Please map the 'Amount' field at minimum.");
      return;
    }
    setImporting(true);
    setError(null);
    try {
      const { plan, preview } = review;
      if (plan.payloads.length === 0) {
        throw new Error('None of the rows in this file can be imported. The review lists why.');
      }
      let giftsAccepted = 0;
      for (let offset = 0; offset < plan.payloads.length; offset += CSV_IMPORT_BATCH_SIZE) {
        const chunk = plan.payloads.slice(offset, offset + CSV_IMPORT_BATCH_SIZE);
        const { data: pipelineResult, error: pipelineError } = await api.invoke(
          'finance-orchestrator',
          {
            provider: 'manual-csv',
            nonprofit_id: nonprofitId,
            payload_type: 'donation',
            payloads: chunk,
          },
        );
        if (pipelineError) {
          if (giftsAccepted > 0 && onTotalImported) onTotalImported();
          throw pipelineError;
        }
        const metrics = (pipelineResult as { metrics?: { successful?: number } } | null)?.metrics;
        giftsAccepted += metrics?.successful ?? chunk.length;
      }
      setResult({ donors: preview.donorCount, gifts: giftsAccepted });
      if (onTotalImported) onTotalImported();
    } catch (err) {
      setError((err as { message?: string } | null)?.message ?? 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const resetCsv = () => {
    sourcesRef.current = [];
    setData(null);
    setFile(null);
    setSources([]);
    setProposal(null);
    setActivePreset('generic');
  };

  return (
    <Modal isOpen onClose={onClose} size="lg" aria-label="Import Donor List">
      <Modal.Body padding="lg">
        <ImporterHeader onClose={onClose} />

        <input
          ref={addSourceRef}
          type="file"
          accept={DONOR_SHEET_ACCEPT}
          data-testid="add-csv-source-input"
          style={{ display: 'none' }}
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = '';
            if (picked) parseCsvIntoSource(picked, true);
          }}
        />

        {!data && !result && !syncResult && (
          <ImportModeTabs
            importMode={importMode}
            onSelectMode={(mode) => {
              setImportMode(mode === 'crm' ? 'crm' : 'csv');
              setError(null);
            }}
          />
        )}

        {importMode === 'csv' && !data && !result && (
          <CsvDropzone
            parsing={parsing}
            fileInputRef={fileInputRef}
            onBrowse={() => fileInputRef.current?.click()}
            onFileSelect={(e) => {
              const picked = e.target.files?.[0];
              if (picked) parseCsvIntoSource(picked, false);
            }}
            onFileDrop={(dropped) => parseCsvIntoSource(dropped, false)}
          />
        )}

        {importMode === 'crm' && !syncResult && (
          <CrmConnectPanel
            sfConnected={sfConnected}
            syncing={syncing}
            error={error}
            onSync={() => {
              setError(null);
              return runSync();
            }}
            onConnect={() => (onNavigateToIntegrations ? onNavigateToIntegrations() : onClose())}
          />
        )}

        {syncResult && <CrmSyncResult syncResult={syncResult} onClose={onClose} />}

        {data && !result && preparedSummary && (
          <MultiSourcePresetBanner
            sources={sources}
            activePreset={activePreset}
            summary={preparedSummary}
            onSelectPreset={(preset) => {
              if (sources.length === 1) applySources([{ ...sources[0], preset }], preset);
            }}
            onAddSourceClick={() => addSourceRef.current?.click()}
          />
        )}

        {data && !result && stage === 'map' && (
          <CsvMappingForm
            file={sources.length > 1 ? { name: `${sources.length} CSV sources combined` } : file}
            data={data}
            mapping={mapping}
            bindings={review?.described.bindings ?? proposal?.bindings ?? []}
            error={error}
            importing={importing}
            onChangeFile={resetCsv}
            onMappingChange={({ key, value }: { key: string; value: string }) =>
              setMapping((prev) => ({ ...prev, [key]: value }))
            }
            onImport={handleReview}
          />
        )}

        {data && !result && stage === 'review' && review && (
          <ImportReviewPanel
            fileName={sources.length > 1 ? sources.map((s) => s.fileName).join(' + ') : file?.name}
            preview={review.preview}
            reconciliation={review.reconciliation}
            bindings={review.described.bindings}
            importing={importing}
            error={error}
            onBack={() => {
              setError(null);
              setStage('map');
            }}
            onConfirm={handleImport}
          />
        )}

        {result && <ImportResult result={result} onClose={onClose} />}
        <style>{`
          .spin { animation: spin 1s linear infinite; }
          @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        `}</style>
      </Modal.Body>
    </Modal>
  );
};

export default DonorImporter;
