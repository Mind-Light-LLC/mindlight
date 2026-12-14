import React from 'react';
import { motion } from 'framer-motion';
import { FileSpreadsheet, X } from 'lucide-react';

/**
 * A preview, not the list (D1.4c): a sanity check of the parsed file before
 * the import sends every row. The first five rows and six columns are shown;
 * the copy states the total found and how many columns are not shown.
 */
const PREVIEW_ROWS = 5;
const PREVIEW_COLUMNS = 6;

const BeneficiaryImportPreview = ({ importPreview, setImportPreview, confirmImport }) => {
  const columnKeys = Object.keys(importPreview.rows[0] || {});
  const hiddenColumns = Math.max(0, columnKeys.length - PREVIEW_COLUMNS);
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      style={{
        background: 'var(--ml-color-surface-card, #fff)',
        borderRadius: '20px',
        padding: '1.5rem',
        border: '2px solid rgba(212, 175, 55, 0.3)',
        boxShadow: '0 8px 30px rgba(0,0,0,0.08)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1rem',
        }}
      >
        <div>
          <h4
            style={{
              fontSize: '1rem',
              fontWeight: '800',
              margin: 0,
              color: 'var(--ml-color-text-primary, #1a1a1a)',
            }}
          >
            <FileSpreadsheet
              size={18}
              style={{ display: 'inline', verticalAlign: 'middle', marginRight: '0.5rem' }}
            />
            Import Preview — {importPreview.fileName}
          </h4>
          <p
            style={{
              fontSize: '0.8rem',
              color: 'var(--ml-color-text-muted, #888)',
              margin: '0.25rem 0 0 0',
            }}
          >
            {importPreview.totalRows} record{importPreview.totalRows !== 1 ? 's' : ''} found.
            Showing first {Math.min(importPreview.rows.length, PREVIEW_ROWS)}
            {hiddenColumns > 0 ? `, and ${PREVIEW_COLUMNS} of ${columnKeys.length} columns` : ''}.
          </p>
        </div>
        <button
          onClick={() => setImportPreview(null)}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--ml-color-text-muted)',
            padding: '0.25rem',
          }}
        >
          <X size={18} />
        </button>
      </div>

      <div
        style={{
          overflowX: 'auto',
          borderRadius: '12px',
          border: '1px solid rgba(0,0,0,0.06)',
          marginBottom: '1rem',
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
          <thead>
            <tr style={{ background: 'var(--ml-glass-surface-bg)' }}>
              {columnKeys.slice(0, PREVIEW_COLUMNS).map((key) => (
                <th
                  key={key}
                  style={{
                    padding: '0.6rem 0.75rem',
                    textAlign: 'left',
                    fontWeight: '700',
                    color: 'var(--ml-color-text-muted)',
                    borderBottom: '1px solid rgba(0,0,0,0.06)',
                  }}
                >
                  {key}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {importPreview.rows.slice(0, PREVIEW_ROWS).map((row, i) => (
              <tr key={i} style={{ borderBottom: '1px solid rgba(0,0,0,0.03)' }}>
                {Object.values(row)
                  .slice(0, PREVIEW_COLUMNS)
                  .map((val, j) => (
                    <td
                      key={j}
                      style={{ padding: '0.5rem 0.75rem', color: 'var(--ml-color-text-primary)' }}
                    >
                      {String(val)}
                    </td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
        <button
          onClick={() => setImportPreview(null)}
          style={{
            padding: '0.6rem 1.25rem',
            background: 'transparent',
            border: '1px solid rgba(0,0,0,0.1)',
            borderRadius: '10px',
            fontSize: '0.8rem',
            fontWeight: '700',
            cursor: 'pointer',
            color: 'var(--ml-color-text-muted, #666)',
          }}
        >
          Cancel
        </button>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={confirmImport}
          style={{
            padding: '0.6rem 1.25rem',
            background: 'linear-gradient(135deg, var(--ml-color-success), #B8860B)',
            border: 'none',
            borderRadius: '10px',
            fontSize: '0.8rem',
            fontWeight: '800',
            cursor: 'pointer',
            color: '#000',
            boxShadow: '0 4px 12px rgba(212, 175, 55, 0.3)',
          }}
        >
          Import {importPreview.totalRows} Records
        </motion.button>
      </div>
    </motion.div>
  );
};

export default BeneficiaryImportPreview;
