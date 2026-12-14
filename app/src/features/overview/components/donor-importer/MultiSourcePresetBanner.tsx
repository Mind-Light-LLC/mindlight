import React from 'react';
import { Plus } from 'lucide-react';
import {
  DONOR_CSV_PRESETS,
  type DonorCsvPresetId,
  type MultiSourceSummaryCounts,
  type StagedCsvSourceFile,
} from './multiSourcePresets';

export interface MultiSourcePresetBannerProps {
  sources: readonly StagedCsvSourceFile[];
  activePreset: DonorCsvPresetId;
  summary: MultiSourceSummaryCounts;
  onSelectPreset?: (preset: DonorCsvPresetId) => void;
  onAddSourceClick?: () => void;
}

const PRESET_ORDER: readonly DonorCsvPresetId[] = ['keela', 'paybee', 'matching_gift', 'generic'];

export const MultiSourcePresetBanner: React.FC<MultiSourcePresetBannerProps> = ({
  sources,
  activePreset,
  summary,
  onSelectPreset,
  onAddSourceClick,
}) => {
  const presetMeta = DONOR_CSV_PRESETS[activePreset];
  const multiFile = sources.length > 1;

  return (
    <div
      data-testid="multisource-preset-banner"
      style={{
        padding: '0.85rem 1rem',
        marginBottom: '1rem',
        borderRadius: '12px',
        background: '#f8fafc',
        border: '1px solid #e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          {multiFile ? (
            sources.map((src, idx) => (
              <span
                key={`${src.fileName}-${idx}`}
                data-testid={`source-preset-badge-${src.preset}`}
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  padding: '0.2rem 0.55rem',
                  borderRadius: '999px',
                  background: '#fef3c7',
                  color: '#92400e',
                }}
              >
                {DONOR_CSV_PRESETS[src.preset].badge}: {src.fileName}
              </span>
            ))
          ) : (
            <span
              data-testid={`source-preset-badge-${activePreset}`}
              style={{
                fontSize: '0.72rem',
                fontWeight: 800,
                padding: '0.2rem 0.55rem',
                borderRadius: '999px',
                background: '#fef3c7',
                color: '#92400e',
              }}
            >
              Preset: {presetMeta.badge}
            </span>
          )}
        </div>

        {onAddSourceClick && (
          <button
            type="button"
            data-testid="add-csv-source-btn"
            onClick={onAddSourceClick}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.3rem 0.65rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#1e293b',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Plus size={13} /> Add CSV Source
          </button>
        )}
      </div>

      {!multiFile && onSelectPreset && (
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
          {PRESET_ORDER.map((id) => {
            const active = id === activePreset;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectPreset(id)}
                style={{
                  padding: '0.22rem 0.55rem',
                  borderRadius: '999px',
                  border: active ? '1px solid #d4af37' : '1px solid #e2e8f0',
                  background: active ? '#fffbeb' : '#ffffff',
                  color: active ? '#78350f' : '#475569',
                  fontSize: '0.7rem',
                  fontWeight: active ? 800 : 600,
                  cursor: 'pointer',
                }}
              >
                {DONOR_CSV_PRESETS[id].label}
              </button>
            );
          })}
        </div>
      )}

      <div
        data-testid="multisource-dedup-summary"
        style={{
          display: 'flex',
          gap: '0.75rem',
          flexWrap: 'wrap',
          fontSize: '0.74rem',
          color: '#334155',
          fontWeight: 600,
        }}
      >
        <span>{summary.rawRows} raw rows</span>
        <span>{summary.cleanedGifts} cleaned gifts</span>
        <span>{summary.deduplicatedConstituents} constituents</span>
        {summary.duplicatesCollapsed > 0 && (
          <span style={{ color: '#b45309' }}>
            {summary.duplicatesCollapsed} duplicate{summary.duplicatesCollapsed === 1 ? '' : 's'}{' '}
            collapsed
          </span>
        )}
        {summary.matchingGiftRows > 0 && (
          <span style={{ color: '#047857' }}>
            {summary.matchingGiftRows} matching gift{summary.matchingGiftRows === 1 ? '' : 's'}
          </span>
        )}
      </div>
    </div>
  );
};
