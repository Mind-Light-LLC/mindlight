import React, { useCallback, useRef, useState } from 'react';
import Papa from 'papaparse';
import { api } from '@api/client';
import { useToast } from '@components/ui/Toast';

type KeelaCsvImportProps = {
  nonprofitId: string;
  onComplete?: () => void;
};

/**
 * Keela CSV import: contacts export first, then donations export.
 * Uses canonical intake on the finance-orchestrator edge path.
 */
export function KeelaCsvImport({ nonprofitId, onComplete }: KeelaCsvImportProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const importFile = useCallback(
    async (file: File) => {
      if (!nonprofitId) return;
      setBusy(true);
      try {
        const text = await file.text();
        const parsed = Papa.parse<Record<string, string>>(text, {
          header: true,
          skipEmptyLines: true,
        });
        if (parsed.errors?.length) {
          throw new Error(parsed.errors[0]?.message || 'Could not parse CSV');
        }
        const rows = (parsed.data ?? []).filter((row) =>
          Object.values(row).some((v) => String(v ?? '').trim().length > 0),
        );
        const headers = parsed.meta.fields?.filter(Boolean) ?? [];
        if (!headers.length || !rows.length) {
          throw new Error('No rows found in this CSV');
        }

        const { data, error } = await api.invoke('finance-orchestrator', {
          provider: 'keela',
          nonprofit_id: nonprofitId,
          canonical_import: true,
          headers,
          rows,
        });
        if (error) throw error;

        const metrics = data?.metrics ?? {};
        toast.success(
          `Keela import finished: ${metrics.contacts ?? 0} contacts, ${metrics.donations ?? 0} gifts.`,
        );
        onComplete?.();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Keela import failed';
        toast.error(message);
      } finally {
        setBusy(false);
      }
    },
    [nonprofitId, onComplete, toast],
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <p
        style={{ margin: 0, fontSize: '0.85rem', color: 'var(--ml-color-text-secondary, #64748b)' }}
      >
        Export contacts and donations from Keela as CSV. Import contacts first, then gifts, so
        Origin IDs link correctly.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => fileInputRef.current?.click()}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.55rem 0.85rem',
          borderRadius: 10,
          border: '1px solid var(--ml-color-border-subtle, rgba(128,128,128,0.25))',
          background: 'transparent',
          color: 'inherit',
          font: 'inherit',
          textAlign: 'left',
          outlineOffset: 2,
          cursor: busy ? 'not-allowed' : 'pointer',
          opacity: busy ? 0.6 : 1,
        }}
      >
        <span>{busy ? 'Importing…' : 'Choose Keela CSV'}</span>
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        aria-label="Keela CSV file"
        disabled={busy}
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) importFile(file);
          e.target.value = '';
        }}
      />
    </div>
  );
}
