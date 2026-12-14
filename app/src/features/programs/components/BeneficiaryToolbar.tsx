import React, { type RefObject } from 'react';
import { motion } from 'framer-motion';
import { Camera, Download, FileSpreadsheet, Plus } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';

interface ProgramOption {
  id: string;
  name: string;
}

interface BeneficiaryToolbarProps {
  /** `enrolled` shows the roster count + Add Person; `import` shows Template + Import XLSX. */
  mode?: 'enrolled' | 'import';
  programs: ProgramOption[];
  selectedProgramId: string;
  // eslint-disable-next-line no-unused-vars
  setSelectedProgramId: (id: string) => void;
  filteredCount: number;
  canAddBeneficiaries: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  // eslint-disable-next-line no-unused-vars
  handleFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  downloadTemplate: () => void;
  showAddForm: boolean;
  // eslint-disable-next-line no-unused-vars
  setShowAddForm: (next: boolean) => void;
  onOpenIntake?: () => void;
  onOpenPhotoCapture?: () => void;
}

const secondaryButtonStyle: React.CSSProperties = {
  padding: '0.5rem 0.75rem',
  background: 'var(--ml-color-surface-card, #fff)',
  border: '1px solid rgba(0,0,0,0.1)',
  borderRadius: '10px',
  fontSize: '0.75rem',
  fontWeight: '700',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '0.35rem',
};

const BeneficiaryToolbar = ({
  mode = 'enrolled',
  programs,
  selectedProgramId,
  setSelectedProgramId,
  filteredCount,
  canAddBeneficiaries,
  fileInputRef,
  handleFileSelect,
  downloadTemplate,
  showAddForm,
  setShowAddForm,
  onOpenIntake,
  onOpenPhotoCapture,
}: BeneficiaryToolbarProps) => {
  const isImport = mode === 'import';

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <label
          style={{
            fontSize: '0.8rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-muted, #666)',
          }}
        >
          {isImport ? 'Import into:' : 'Program:'}
        </label>
        {/* A context switcher, not a form field: it reports which program the
            roster below is showing. `inline` drops the box and lets it tint to
            the Programs accent. */}
        <CustomSelect
          variant="inline"
          aria-label={isImport ? 'Import into program' : 'Program'}
          value={selectedProgramId}
          onChange={(e) => setSelectedProgramId(e.target.value)}
        >
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </CustomSelect>
        {!isImport && (
          <span
            style={{
              padding: '0.3rem 0.75rem',
              background: 'rgba(16, 185, 129, 0.1)',
              borderRadius: '50px',
              fontSize: '0.75rem',
              fontWeight: '700',
              color: 'var(--ml-color-success)',
            }}
          >
            {filteredCount} enrolled
          </span>
        )}
      </div>

      {canAddBeneficiaries ? (
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {isImport ? (
            <>
              <input
                type="file"
                ref={fileInputRef}
                accept=".xlsx,.xls,.csv"
                onChange={handleFileSelect}
                style={{ display: 'none' }}
              />
              <button
                onClick={downloadTemplate}
                style={{ ...secondaryButtonStyle, color: 'var(--ml-color-text-muted, #666)' }}
              >
                <Download size={14} /> Template
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                style={{ ...secondaryButtonStyle, color: 'var(--ml-color-text-primary)' }}
              >
                <FileSpreadsheet size={14} /> Import XLSX
              </button>
            </>
          ) : (
            <>
              {onOpenIntake ? (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={onOpenIntake}
                  style={{
                    padding: '0.5rem 0.75rem',
                    background: 'var(--ml-color-success)',
                    border: 'none',
                    borderRadius: '10px',
                    fontSize: '0.75rem',
                    fontWeight: '800',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    color: '#000',
                  }}
                >
                  <Plus size={14} /> Intake &amp; enroll
                </motion.button>
              ) : null}
              <button
                type="button"
                onClick={() => setShowAddForm(!showAddForm)}
                style={{
                  ...secondaryButtonStyle,
                  color: 'var(--ml-color-text-primary)',
                }}
              >
                <Plus size={14} /> Quick add
              </button>
              {onOpenPhotoCapture ? (
                <button
                  type="button"
                  data-testid="programs-capture-photo-btn"
                  onClick={onOpenPhotoCapture}
                  style={{
                    ...secondaryButtonStyle,
                    color: 'var(--ml-color-text-primary)',
                  }}
                >
                  <Camera size={14} /> Capture photo
                </button>
              ) : null}
            </>
          )}
        </div>
      ) : (
        <div
          style={{
            padding: '0.5rem 0.75rem',
            background: 'var(--ml-glass-surface-bg)',
            border: '1px dashed rgba(0,0,0,0.15)',
            borderRadius: '10px',
            fontSize: '0.75rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-muted, #888)',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          Upgrade to Pro to manage beneficiaries
        </div>
      )}
    </div>
  );
};

export default BeneficiaryToolbar;
