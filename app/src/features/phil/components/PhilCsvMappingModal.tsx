import React, { useState } from 'react';
import { FileSpreadsheet, X } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { Modal } from '@components/ui/Modal';
import {
  CANONICAL_COLUMN_TARGETS,
  isCanonicalColumnTarget,
  type CanonicalColumnMapping,
  type CanonicalIntakeDomain,
} from '../contracts/philDataStandard';
import stencil from './philConnectorStencil.module.css';

export interface PhilCsvMappingModalProps {
  isOpen: boolean;
  fileName: string;
  domain: CanonicalIntakeDomain;
  headers: readonly string[];
  sampleRows: readonly (readonly string[])[];
  rowCount: number;
  errorCount: number;
  /** Optional prefilled guesses keyed by source header. */
  initialMapping?: Readonly<Record<string, string>>;
  onClose: () => void;
  onConfirm: (mappings: CanonicalColumnMapping[]) => void;
}

const SAMPLE_ROW_PREVIEW = 3;

export function PhilCsvMappingModal(props: PhilCsvMappingModalProps): React.ReactElement | null {
  const { isOpen, fileName, domain, headers, sampleRows, rowCount, errorCount } = props;
  const { initialMapping, onClose, onConfirm } = props;
  const [choices, setChoices] = useState<Record<string, string>>(() => ({
    ...(initialMapping ?? {}),
  }));
  if (!isOpen) return null;

  const mapped = headers.filter((h) => isCanonicalColumnTarget(choices[h] ?? ''));
  const confirm = (): void => {
    const out: CanonicalColumnMapping[] = [];
    for (const sourceColumn of headers) {
      const target = choices[sourceColumn] ?? '';
      if (isCanonicalColumnTarget(target)) out.push({ domain, sourceColumn, target });
    }
    onConfirm(out);
  };

  return (
    <Modal isOpen onClose={onClose} size="lg" aria-label="Map CSV columns">
      <div data-testid="phil-csv-mapping-modal" className={stencil.modalShell}>
        <div className={stencil.modalHeader}>
          <div className={stencil.cardMeta}>
            <h2 className={stencil.modalTitle}>Map your columns</h2>
            <p className={stencil.modalSub} data-testid="phil-csv-summary">
              <FileSpreadsheet size={12} />
              <span data-testid="phil-csv-file-name">{fileName}</span>
              {' · '}
              <span data-testid="phil-csv-row-count">{`${rowCount} rows`}</span>
              {' · '}
              <span data-testid="phil-csv-error-count">{`${errorCount} errors`}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className={stencil.closeBtn}
          >
            <X size={18} />
          </button>
        </div>

        <div className={stencil.modalBody}>
          <div className={stencil.tableWrap}>
            <table className={stencil.table}>
              <thead>
                <tr>
                  <th className={stencil.th}>Source column</th>
                  <th className={stencil.th}>Maps to</th>
                </tr>
              </thead>
              <tbody>
                {headers.map((header) => (
                  <tr key={header}>
                    <td className={stencil.td}>{header}</td>
                    <td className={stencil.td}>
                      <CustomSelect
                        aria-label={`Map ${header}`}
                        data-testid={`phil-csv-map-${header}`}
                        value={choices[header] ?? ''}
                        onChange={(e) =>
                          setChoices((prev) => ({ ...prev, [header]: e.target.value }))
                        }
                        options={[
                          { value: '', label: 'Skip this column' },
                          ...CANONICAL_COLUMN_TARGETS.map((target) => ({
                            value: target,
                            label: target,
                          })),
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={stencil.fieldLabel} style={{ marginBottom: 0 }}>
            Sample rows
          </div>
          <div className={stencil.tableWrap}>
            <table className={stencil.table} data-testid="phil-csv-sample">
              <thead>
                <tr>
                  {headers.map((h) => (
                    <th key={h} className={stencil.th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sampleRows.slice(0, SAMPLE_ROW_PREVIEW).map((row, i) => (
                  <tr key={`${i}-${row.join('|')}`}>
                    {headers.map((h, c) => (
                      <td key={h} className={stencil.td}>
                        {row[c] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {sampleRows.length > SAMPLE_ROW_PREVIEW && (
            <p className={stencil.subtitle} data-testid="phil-csv-sample-hidden">
              {`${sampleRows.length - SAMPLE_ROW_PREVIEW} more sample rows hidden. All ${rowCount} rows are imported.`}
            </p>
          )}
        </div>

        <div className={stencil.modalFooter}>
          <span className={stencil.auditNote}>Editable review before persistence</span>
          <div className={stencil.footerBtns}>
            <button
              type="button"
              onClick={onClose}
              data-testid="phil-csv-cancel"
              className={stencil.secondaryBtn}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={mapped.length === 0}
              onClick={confirm}
              data-testid="phil-csv-confirm"
              className={stencil.primaryBtn}
            >
              Import Verified Rows
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
