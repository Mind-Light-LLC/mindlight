import React from 'react';
import { FileText, AlertCircle, Loader2, ArrowRight } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { CONTACT_FIELDS, GIFT_FIELDS } from './mappingFields';
import { CONFIDENT_AT, type MappingBinding } from './mappingEngine';
import type { DonorImportMapping } from './types';

interface CsvMappingFormProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  file: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  mapping: DonorImportMapping;
  /** Evidence behind each bound column, so a guess does not look like a fact. */
  bindings: readonly MappingBinding[];
  error: string | null;
  importing: boolean;
  onChangeFile: () => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onMappingChange: (e: any) => void;
  onImport: () => void;
}

/**
 * Only shown for a binding the engine is not sure about. A checkmark on every
 * confident row would make the page noisy and train the eye to skip it, which
 * is exactly what has to not happen to the one row that needs a look.
 */
const UncertainNote = ({ binding }: { binding: MappingBinding }) => (
  <span
    style={{
      display: 'block',
      fontWeight: 600,
      fontSize: '0.7rem',
      color: '#b45309',
      marginTop: '0.15rem',
    }}
  >
    Please check. {binding.reason}
  </span>
);

export const CsvMappingForm = ({
  file,
  data,
  mapping,
  bindings,
  error,
  importing,
  onChangeFile,
  onMappingChange,
  onImport,
}: CsvMappingFormProps) => {
  const uncertain = new Map(
    bindings.filter((b) => b.confidence < CONFIDENT_AT).map((b) => [b.field, b]),
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div
        style={{
          padding: '1rem',
          background: '#f8f8f8',
          borderRadius: '12px',
          border: '1px solid #eee',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            marginBottom: '0.5rem',
          }}
        >
          <FileText size={18} color="#D4AF37" />
          <span style={{ fontWeight: '700', fontSize: '0.9rem' }}>{file?.name}</span>
          <span style={{ fontSize: '0.75rem', color: '#888' }}>({data.length} rows detected)</span>
        </div>
        <button
          onClick={onChangeFile}
          style={{
            fontSize: '0.7rem',
            color: '#D4AF37',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontWeight: '700',
            padding: 0,
          }}
        >
          CHANGE FILE
        </button>
      </div>

      <div>
        <div
          style={{
            fontSize: '0.8rem',
            fontWeight: '800',
            color: '#000',
            marginBottom: '1rem',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
          }}
        >
          Field Mapping
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {[...CONTACT_FIELDS, ...GIFT_FIELDS].map((field) => (
            <div
              key={field.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1rem',
              }}
            >
              <span style={{ fontSize: '0.85rem', color: '#555', fontWeight: '600' }}>
                {field.label} {field.required && <span style={{ color: '#ef4444' }}>*</span>}
                {field.hint && (
                  <span
                    style={{
                      display: 'block',
                      fontWeight: 400,
                      fontSize: '0.72rem',
                      color: '#888',
                    }}
                  >
                    {field.hint}
                  </span>
                )}
                {uncertain.has(field.key) && (
                  <UncertainNote binding={uncertain.get(field.key) as MappingBinding} />
                )}
              </span>
              <CustomSelect
                value={mapping[field.key] || ''}
                onChange={(e) => onMappingChange({ key: field.key, value: e.target.value })}
                style={{
                  flex: 1,
                  maxWidth: '200px',
                }}
              >
                <option value="">Ignore</option>
                {Object.keys(data[0]).map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </CustomSelect>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div
          style={{
            padding: '0.75rem 1rem',
            background: '#fef2f2',
            border: '1px solid #fee2e2',
            borderRadius: '8px',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            color: '#b91c1c',
            fontSize: '0.8rem',
          }}
        >
          <AlertCircle size={16} /> {error}
        </div>
      )}

      <button
        onClick={onImport}
        disabled={importing || !mapping.amount}
        style={{
          marginTop: '1rem',
          padding: '1rem',
          background: importing || !mapping.amount ? '#eee' : '#D4AF37',
          color: importing || !mapping.amount ? '#aaa' : '#fff',
          border: 'none',
          borderRadius: '12px',
          fontWeight: '800',
          fontSize: '0.9rem',
          cursor: importing || !mapping.amount ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.75rem',
          boxShadow: '0 4px 12px rgba(212,175,55,0.2)',
        }}
      >
        {importing ? (
          <>
            <Loader2 size={20} className="spin" />
            IMPORTING...
          </>
        ) : (
          <>
            REVIEW IMPORT <ArrowRight size={20} />
          </>
        )}
      </button>
    </div>
  );
};
