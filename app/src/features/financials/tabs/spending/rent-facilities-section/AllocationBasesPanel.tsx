import React, { useCallback, useContext, useEffect, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Pencil, PieChart, Plus, Trash2 } from 'lucide-react';
import { costAllocationBasesApi } from '@api/domains/costAllocationBases';
import { SurfaceState } from '@components/ui/SurfaceState';
import { colors } from '@styles/tokens';
import {
  FINANCIAL_NEUTRAL_SURFACE,
  FINANCIAL_TAB_ACCENT,
} from '../../../theme/financialGlassTheme';
import { AddAllocationBasisModal } from './AddAllocationBasisModal';
import {
  basisLabel,
  type AllocationBasisRow,
  type AllocationBasisSavePayload,
} from './allocationBasisModel';

type ApiResult = { error?: { message?: string } | null };
type CostAllocationBasesApiExtended = typeof costAllocationBasesApi & {
  updateCostAllocationBasis?: (id: string, patch: Record<string, unknown>) => Promise<ApiResult>;
};

export interface AllocationBasesPanelProps {
  nonprofitId?: string | null;
}

export const AllocationBasesPanel = ({ nonprofitId }: AllocationBasesPanelProps) => {
  const queryClient = useContext(QueryClientContext);
  const [rows, setRows] = useState<AllocationBasisRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBasis, setEditingBasis] = useState<AllocationBasisRow | null>(null);

  const invalidateBasesCache = useCallback(() => {
    if (!queryClient) return;
    void queryClient.invalidateQueries({
      queryKey: ['financials', 'card-grid', 'costAllocationBases'],
    });
  }, [queryClient]);

  const fetchData = useCallback(async () => {
    if (!nonprofitId) {
      setRows([]);
      setLoadError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    const { data, error } = await costAllocationBasesApi.listCostAllocationBases(nonprofitId);
    if (error) {
      setRows([]);
      setLoadError(error.message || 'Allocation bases could not be loaded.');
      setLoading(false);
      return;
    }
    setRows(Array.isArray(data) ? (data as AllocationBasisRow[]) : []);
    setLoading(false);
  }, [nonprofitId]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const handleSave = async (draft: AllocationBasisSavePayload) => {
    if (!nonprofitId) throw new Error('Missing organization');
    const cleanPatch = {
      name: draft.name.trim(),
      basis_type: draft.basis_type,
      program_pct: draft.program_pct,
      management_pct: draft.management_pct,
      fundraising_pct: draft.fundraising_pct,
      effective_from: draft.effective_from,
      note: draft.note.trim() || null,
    };

    if (editingBasis?.id) {
      const extApi = costAllocationBasesApi as CostAllocationBasesApiExtended;
      if (typeof extApi.updateCostAllocationBasis === 'function') {
        const { error } = await extApi.updateCostAllocationBasis(editingBasis.id, cleanPatch);
        if (error) throw new Error(error.message || 'Update failed');
      } else {
        const delRes = await costAllocationBasesApi.softDeleteCostAllocationBasis(editingBasis.id);
        if (delRes.error) throw new Error(delRes.error.message || 'Update failed');
        const createRes = await costAllocationBasesApi.createCostAllocationBasis({
          nonprofit_id: nonprofitId,
          tenant_id: nonprofitId,
          ...cleanPatch,
        });
        if (createRes.error) throw new Error(createRes.error.message || 'Update failed');
      }
    } else {
      const { error } = await costAllocationBasesApi.createCostAllocationBasis({
        nonprofit_id: nonprofitId,
        tenant_id: nonprofitId,
        ...cleanPatch,
      });
      if (error) throw new Error(error.message || 'Save failed');
    }

    setEditingBasis(null);
    await fetchData();
    invalidateBasesCache();
  };

  const handleDelete = async (id: string) => {
    const { error } = await costAllocationBasesApi.softDeleteCostAllocationBasis(id);
    if (!error) {
      setRows((prev) => prev.filter((r) => r.id !== id));
      invalidateBasesCache();
    }
  };

  if (!nonprofitId) return null;

  return (
    <div
      style={{
        background: FINANCIAL_NEUTRAL_SURFACE.background,
        border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
        borderRadius: '24px',
        padding: '1.75rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.25rem',
          gap: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              background: `color-mix(in srgb, ${FINANCIAL_TAB_ACCENT} 12%, transparent)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <PieChart size={22} color={FINANCIAL_TAB_ACCENT} />
          </div>
          <div>
            <h3
              style={{
                fontSize: '1.1rem',
                fontWeight: 800,
                margin: 0,
                color: 'var(--ml-color-text-primary)',
              }}
            >
              Allocation bases
            </h3>
            <p
              style={{
                fontSize: '0.8rem',
                color: 'var(--ml-color-text-muted)',
                margin: '0.15rem 0 0 0',
              }}
            >
              Sq ft, FTE, or percent recipes that split shared costs across functions
            </p>
          </div>
        </div>
        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            setEditingBasis(null);
            setModalOpen(true);
          }}
          style={{
            padding: '0.6rem 1.25rem',
            borderRadius: '12px',
            border: 'none',
            background: FINANCIAL_TAB_ACCENT,
            color: 'var(--ml-color-text-inverse, #fff)',
            fontSize: '0.82rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <Plus size={16} /> Add basis
        </motion.button>
      </div>

      {loadError ? (
        <SurfaceState
          state="error"
          title="Allocation bases could not load"
          message={loadError}
          retry={() => void fetchData()}
        />
      ) : loading ? (
        <div
          role="status"
          style={{
            padding: '2rem',
            textAlign: 'center',
            color: 'var(--ml-color-text-muted)',
            fontSize: '0.85rem',
          }}
        >
          Loading allocation bases...
        </div>
      ) : loadError ? (
        <div
          role="alert"
          style={{
            padding: '1.75rem',
            textAlign: 'center',
            borderRadius: 16,
            background: 'var(--ml-color-surface-muted)',
            color: 'var(--ml-color-danger)',
            fontSize: '0.85rem',
          }}
        >
          <p style={{ margin: '0 0 0.75rem', fontWeight: 600 }}>{loadError}</p>
          <button
            type="button"
            onClick={() => void fetchData()}
            style={{
              padding: '0.45rem 1rem',
              borderRadius: 999,
              border: '1px solid var(--ml-color-border-subtle)',
              background: 'transparent',
              color: 'var(--ml-color-text-primary)',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Retry
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '2.5rem 1.5rem',
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            borderRadius: '20px',
            border: '2px dashed var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: '0.85rem',
              color: 'var(--ml-color-text-muted)',
              maxWidth: 420,
              marginLeft: 'auto',
              marginRight: 'auto',
            }}
          >
            No allocation bases yet. Add a recipe before tagging rent or payroll lines with a basis.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {rows.map((row) => (
            <div
              key={row.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.9rem',
                padding: '1rem 1.15rem',
                borderRadius: 16,
                border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: '0.9rem',
                    color: 'var(--ml-color-text-primary)',
                  }}
                >
                  {row.name}
                </div>
                <div
                  style={{
                    fontSize: '0.75rem',
                    color: 'var(--ml-color-text-muted)',
                    marginTop: '0.2rem',
                  }}
                >
                  {`${basisLabel(row.basis_type)} · Program ${Number(row.program_pct)}% · Management ${Number(row.management_pct)}% · Fundraising ${Number(row.fundraising_pct)}% · from ${row.effective_from}`}
                </div>
                {row.note ? (
                  <div
                    style={{
                      fontSize: '0.72rem',
                      color: 'var(--ml-color-text-muted)',
                      marginTop: '0.15rem',
                    }}
                  >
                    {row.note}
                  </div>
                ) : null}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <button
                  type="button"
                  onClick={() => {
                    setEditingBasis(row);
                    setModalOpen(true);
                  }}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
                    background: FINANCIAL_NEUTRAL_SURFACE.background,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--ml-color-text-secondary)',
                  }}
                  aria-label={`Edit ${row.name}`}
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(row.id)}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    border: 'none',
                    background: 'rgba(239,68,68,0.08)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  aria-label={`Delete ${row.name}`}
                >
                  <Trash2 size={13} color={colors.error} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <AddAllocationBasisModal
        isOpen={modalOpen}
        initialBasis={editingBasis}
        onClose={() => {
          setModalOpen(false);
          setEditingBasis(null);
        }}
        onSave={handleSave}
      />
    </div>
  );
};

export default AllocationBasesPanel;
