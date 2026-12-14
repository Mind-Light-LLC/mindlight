import { MlGlassPanel } from '@components/ui/MlGlassPanel/MlGlassPanel';
import { colors, radius, typography } from '@styles/tokens';

import { useProgramSurfaceRecords } from '../../hooks/useProgramSurfaceRecords';
import type { ProgramSurfaceModuleProps } from '../../registry/moduleRegistry';
import { InventoryAddForm } from './InventoryAddForm';
import { InventoryList } from './InventoryList';
import { computeInventoryTotals, parseInventoryConfig, parseInventoryItem } from './inventoryModel';

export function InventoryCatalogModule({
  module,
  programId,
  nonprofitId,
}: ProgramSurfaceModuleProps) {
  const config = parseInventoryConfig(module);
  const { records, loading, error, addRecord, editRecord, deleteRecord } = useProgramSurfaceRecords(
    {
      programId,
      nonprofitId,
      moduleId: module.id,
      moduleType: 'inventory_catalog',
    },
  );

  const totals = computeInventoryTotals(records.map((r) => parseInventoryItem(r.data)));

  return (
    <MlGlassPanel data-testid="program-module-inventory_catalog">
      <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: '0.5rem',
          }}
        >
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: colors.textPrimary }}>
            {module.title}
          </h3>
          <span style={{ fontSize: typography.sm, color: colors.textSecondary }}>
            {totals.onHand} {config.unitLabel} on hand
          </span>
        </div>

        <InventoryAddForm
          config={config}
          disabled={!nonprofitId}
          onAdd={(item) => void addRecord({ ...item })}
        />

        {error ? <div style={{ fontSize: typography.sm, color: colors.error }}>{error}</div> : null}

        {loading ? (
          <div style={{ fontSize: typography.sm, color: colors.textTertiary }}>Loading records</div>
        ) : records.length === 0 ? (
          <div
            style={{
              padding: '0.85rem',
              borderRadius: radius.lg,
              background: colors.overlay3,
              fontSize: typography.base,
              color: colors.textTertiary,
            }}
          >
            No {config.unitLabel} yet. Add your first {config.directions.join(' or ')} entry above.
          </div>
        ) : (
          <>
            <InventoryList
              records={records}
              onAdjust={(record, nextQuantity) =>
                void editRecord(record.id, { ...record.data, quantity: nextQuantity })
              }
              onRemove={(record) => void deleteRecord(record.id)}
            />
            <div
              style={{
                display: 'flex',
                gap: '1rem',
                fontSize: typography.sm,
                color: colors.textSecondary,
              }}
            >
              <span>In: {totals.inbound}</span>
              <span>Out: {totals.outbound}</span>
              <span style={{ fontWeight: typography.bold, color: colors.textPrimary }}>
                On hand: {totals.onHand}
              </span>
            </div>
          </>
        )}
      </div>
    </MlGlassPanel>
  );
}
