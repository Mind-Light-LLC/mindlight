import React from 'react';
import { AlertCircle, CheckCircle2, FileSpreadsheet, FileUp, ShieldCheck, X } from 'lucide-react';
import type { ConnectorCustodyMode } from '@api/domains/integrations';
import { ConnectorMark } from '@components/ui/ConnectorMark';
import { type IntakePreviewState, useInlineCatalogIntake } from './useInlineCatalogIntake';

const DIALOG_SURFACE = {
  plate: 'var(--ml-elev-3)',
  ink: 'var(--ml-color-text-primary)',
  muted: 'var(--ml-color-text-muted)',
  field: 'var(--ml-elev-1)',
  fieldBorder: 'var(--ml-color-border-strong)',
  quietBorder: 'var(--ml-color-border-subtle)',
} as const;

export interface InlineCatalogIntakeModalProps {
  provider: string;
  nonprofitId?: string | null;
  custody?: ConnectorCustodyMode;
  onConnected: (syncSummary: Record<string, unknown>) => void;
  onCancel: () => void;
}

const S: Record<string, React.CSSProperties> = {
  shell: {
    display: 'flex',
    flexDirection: 'column',
    color: DIALOG_SURFACE.ink,
    maxHeight: '82vh',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.75rem',
    padding: '1.15rem 1.5rem',
    borderBottom: `1px solid ${DIALOG_SURFACE.quietBorder}`,
  },
  headerLeft: { display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 },
  title: { margin: 0, fontSize: '0.95rem', fontWeight: 600, color: DIALOG_SURFACE.ink },
  subtitle: { margin: '0.15rem 0 0', fontSize: '0.76rem', color: DIALOG_SURFACE.muted },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: '999px',
    border: 'none',
    background: 'transparent',
    color: DIALOG_SURFACE.muted,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    flexShrink: 0,
  },
  body: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.95rem',
    padding: '1.25rem 1.5rem',
    overflowY: 'auto',
  },
  guide: {
    padding: '0.75rem 0.9rem',
    borderRadius: '12px',
    background: DIALOG_SURFACE.field,
    border: `1px solid ${DIALOG_SURFACE.quietBorder}`,
    fontSize: '0.82rem',
    color: DIALOG_SURFACE.ink,
    lineHeight: 1.45,
  },
  rowBetween: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.5rem',
  },
  pillBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    padding: '0.48rem 0.95rem',
    borderRadius: '999px',
    border: `1px solid ${DIALOG_SURFACE.fieldBorder}`,
    background: 'transparent',
    color: DIALOG_SURFACE.ink,
    fontSize: '0.78rem',
    fontWeight: 600,
    cursor: 'pointer',
  },
  inlineRow: { display: 'inline-flex', alignItems: 'center', gap: '0.35rem' },
  alert: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '0.5rem',
    padding: '0.65rem 0.85rem',
    borderRadius: '12px',
    background: 'color-mix(in srgb, var(--ml-color-danger) 8%, transparent)',
    border: '1px solid color-mix(in srgb, var(--ml-color-danger) 18%, transparent)',
    color: 'var(--ml-color-danger)',
    fontSize: '0.8rem',
  },
  reviewCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.65rem',
    padding: '0.85rem',
    borderRadius: '12px',
    border: `1px solid ${DIALOG_SURFACE.quietBorder}`,
    background: DIALOG_SURFACE.field,
  },
  ruleList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.4rem',
    maxHeight: '180px',
    overflowY: 'auto',
  },
  ruleRow: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', alignItems: 'center' },
  ruleInput: {
    padding: '0.38rem 0.6rem',
    borderRadius: '8px',
    border: `1px solid ${DIALOG_SURFACE.fieldBorder}`,
    background: DIALOG_SURFACE.plate,
    color: DIALOG_SURFACE.ink,
    fontSize: '0.78rem',
    outline: 'none',
  },
  footer: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '0.75rem',
    padding: '0.95rem 1.5rem',
    borderTop: `1px solid ${DIALOG_SURFACE.quietBorder}`,
  },
};

function MappingReviewPanel({
  preview,
  onRuleChange,
}: {
  preview: IntakePreviewState;
  onRuleChange: (idx: number, nextField: string) => void;
}) {
  return (
    <div data-testid="inline-catalog-mapping-review" style={S.reviewCard}>
      <div style={S.rowBetween}>
        <span style={{ ...S.inlineRow, fontSize: '0.8rem', fontWeight: 600 }}>
          <CheckCircle2 size={14} color="var(--ml-color-success)" />
          {preview.rowCount.toLocaleString('en-US')} rows ready to review
        </span>
        <span style={{ fontSize: '0.74rem', color: DIALOG_SURFACE.muted }}>
          Provenance: {preview.profileLabel ?? preview.provenance}
        </span>
      </div>
      <div style={S.ruleList}>
        {preview.rules.map((rule, idx) => (
          <div key={`${rule.sourceHeader}-${idx}`} style={S.ruleRow}>
            <span style={{ fontSize: '0.78rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {rule.sourceHeader}
            </span>
            <input
              type="text"
              aria-label={`Canonical field for ${rule.sourceHeader}`}
              value={rule.canonicalField}
              onChange={(ev) => onRuleChange(idx, ev.target.value)}
              style={S.ruleInput}
            />
          </div>
        ))}
      </div>
      {preview.unmappedHeaders.length > 0 ? (
        <p style={{ margin: 0, fontSize: '0.74rem', color: DIALOG_SURFACE.muted }}>
          Unmapped columns excluded from canonical fields: {preview.unmappedHeaders.join(', ')}
        </p>
      ) : null}
    </div>
  );
}

export function InlineCatalogIntakeModal(props: InlineCatalogIntakeModalProps): React.ReactElement {
  const st = useInlineCatalogIntake(props);
  const confirmDisabled = !st.preview || st.committing;

  return (
    <div data-testid="inline-catalog-intake-modal" style={S.shell}>
      <div style={S.header}>
        <div style={S.headerLeft}>
          <ConnectorMark spec={st.spec} size={38} />
          <div>
            <h3 style={S.title}>Import from {st.spec.name}</h3>
            <p style={S.subtitle}>{st.spec.syncs}</p>
          </div>
        </div>
        <button type="button" onClick={props.onCancel} aria-label="Close modal" style={S.closeBtn}>
          <X size={18} />
        </button>
      </div>

      <div style={S.body}>
        <div style={S.guide}>
          <strong>How to export:</strong> {st.spec.add}
        </div>

        <div style={S.rowBetween}>
          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: DIALOG_SURFACE.muted }}>
            Record custody
          </span>
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            {(['adopted', 'mirrored'] as const).map((mode) => {
              const active = st.selectedCustody === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => st.setSelectedCustody(mode)}
                  style={{
                    ...S.pillBtn,
                    padding: '0.3rem 0.7rem',
                    fontSize: '0.75rem',
                    background: active ? DIALOG_SURFACE.ink : 'transparent',
                    color: active ? DIALOG_SURFACE.plate : DIALOG_SURFACE.ink,
                    borderColor: active ? DIALOG_SURFACE.ink : DIALOG_SURFACE.fieldBorder,
                  }}
                >
                  {mode === 'mirrored' ? 'Live Mirror' : 'Port & Adopt'}
                </button>
              );
            })}
          </div>
        </div>

        <input
          ref={st.fileInputRef}
          type="file"
          accept=".csv,text/csv"
          data-testid="inline-catalog-csv-input"
          aria-label={`Choose ${st.spec.name} CSV export`}
          style={{ display: 'none' }}
          onChange={(e) => void st.handleFileSelected(e)}
        />

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => st.fileInputRef.current?.click()}
            disabled={st.loadingPreview || st.committing}
            style={{ ...S.pillBtn, background: DIALOG_SURFACE.field }}
          >
            <FileSpreadsheet size={14} />
            {st.loadingPreview
              ? 'Reading CSV...'
              : st.preview
                ? `Replace CSV (${st.preview.fileName})`
                : `Choose ${st.spec.name} CSV`}
          </button>

          <button
            type="button"
            data-testid="inline-catalog-doc-upload"
            onClick={st.handleOpenDocumentUpload}
            disabled={st.loadingPreview || st.committing}
            style={S.pillBtn}
          >
            <FileUp size={14} /> Upload document or transcript instead
          </button>
        </div>

        {st.errorMessage ? (
          <div role="alert" style={S.alert}>
            <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{st.errorMessage}</span>
          </div>
        ) : null}

        {st.preview ? (
          <MappingReviewPanel preview={st.preview} onRuleChange={st.handleRuleChange} />
        ) : null}
      </div>

      <div style={S.footer}>
        <span style={{ ...S.inlineRow, fontSize: '0.73rem', color: DIALOG_SURFACE.muted }}>
          <ShieldCheck size={14} /> Tagged to {st.spec.name} for Phil citations
        </span>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button type="button" onClick={props.onCancel} disabled={st.committing} style={S.pillBtn}>
            Cancel
          </button>
          <button
            type="button"
            data-testid="inline-catalog-confirm-import"
            disabled={confirmDisabled}
            onClick={() => void st.handleConfirmImport()}
            style={{
              ...S.pillBtn,
              border: 'none',
              background: DIALOG_SURFACE.ink,
              color: DIALOG_SURFACE.plate,
              opacity: confirmDisabled ? 0.45 : 1,
              cursor: confirmDisabled ? 'not-allowed' : 'pointer',
            }}
          >
            {st.committing ? 'Importing...' : 'Confirm & Import'}
          </button>
        </div>
      </div>
    </div>
  );
}
