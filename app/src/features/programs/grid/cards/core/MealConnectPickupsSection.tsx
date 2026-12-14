import { useMemo, useState } from 'react';
import {
  inferSb1383Category,
  type MealConnectPickupRow,
  type ProgramSurfaceRecord,
  type Sb1383CategoryKey,
} from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import { PHIL_LAUNCH_INTEGRATION_EVENT } from '@features/phil';
import {
  portalActionStyle,
  primaryActionStyle,
  workbenchStyles,
} from '../../workbench/programWorkbenchStyles';

export interface MealConnectPickupsSectionProps {
  readonly pickups: readonly MealConnectPickupRow[];
  readonly programRecords: readonly ProgramSurfaceRecord[];
  readonly donorSitesCount: number;
  readonly loading: boolean;
  readonly error: string | null;
  readonly processingPickupId: string | null;
  readonly onProcessPickup: (input: {
    pickup: MealConnectPickupRow;
    receivedLb: number;
    sb1383Category: Sb1383CategoryKey;
  }) => Promise<boolean> | void;
}

const SB1383_OPTIONS: Array<{ value: Sb1383CategoryKey; label: string }> = [
  { value: 'produce_lb', label: 'Produce' },
  { value: 'dairy_lb', label: 'Dairy' },
  { value: 'protein_lb', label: 'Protein' },
  { value: 'grains_lb', label: 'Grains' },
  { value: 'prepared_lb', label: 'Prepared' },
  { value: 'non_food_lb', label: 'Non-food' },
  { value: 'other_lb', label: 'Other' },
];

function launchMealConnectConnect(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(PHIL_LAUNCH_INTEGRATION_EVENT, {
      detail: { provider: 'mealconnect', label: 'MealConnect', handled: false },
    }),
  );
}

function formatCurrency(value: number): string {
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function MealConnectPickupsSection({
  pickups,
  programRecords,
  donorSitesCount,
  loading,
  error,
  processingPickupId,
  onProcessPickup,
}: MealConnectPickupsSectionProps) {
  const [weightsById, setWeightsById] = useState<Record<string, string>>({});
  const [categoriesById, setCategoriesById] = useState<Record<string, Sb1383CategoryKey>>({});

  const processedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const r of programRecords) {
      const invId = r.data.mealconnect_inventory_id;
      if (typeof invId === 'string' && invId.trim()) ids.add(invId.trim());
    }
    return ids;
  }, [programRecords]);

  const processedCount = pickups.filter((p) => processedIds.has(p.id)).length;
  const incomingCount = Math.max(0, pickups.length - processedCount);
  const totalRescuedLb = pickups.reduce((sum, p) => sum + p.quantityLb, 0);

  const handleSubmit = (pickup: MealConnectPickupRow) => {
    const rawWeight = weightsById[pickup.id] ?? String(pickup.quantityLb);
    const parsed = Number(rawWeight);
    const receivedLb = Number.isFinite(parsed) && parsed >= 0 ? parsed : pickup.quantityLb;
    const sb1383Category = categoriesById[pickup.id] ?? inferSb1383Category(pickup.category);
    void onProcessPickup({ pickup, receivedLb, sb1383Category });
  };

  return (
    <section
      style={workbenchStyles.sectionCard}
      aria-label="MealConnect Pickups & Processing"
      data-testid="mealconnect-pickups-section"
    >
      <div style={workbenchStyles.rowTop}>
        <div>
          <strong>MealConnect Pickups &amp; Processing</strong>
          <p style={workbenchStyles.subcopy}>
            Process synced MealConnect donations directly into your SB 1383 scale sheet and shared
            pantry.
          </p>
        </div>
        <div style={workbenchStyles.actionRow}>
          <span style={workbenchStyles.badge}>{incomingCount} incoming to process</span>
          <span style={workbenchStyles.badge}>{processedCount} processed</span>
          <span style={workbenchStyles.badge}>
            {totalRescuedLb.toLocaleString('en-US')} total lb rescued
          </span>
          {donorSitesCount > 0 ? (
            <span style={workbenchStyles.badge}>
              {donorSitesCount} donor {donorSitesCount === 1 ? 'site' : 'sites'}
            </span>
          ) : null}
          {pickups.length > 0 ? (
            <button type="button" style={portalActionStyle()} onClick={launchMealConnectConnect}>
              Sync / Import MealConnect
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div role="alert" style={workbenchStyles.receiptBanner}>
          {error}
        </div>
      ) : null}

      {loading && pickups.length === 0 ? (
        <p style={workbenchStyles.label}>Loading synced MealConnect pickups...</p>
      ) : pickups.length === 0 ? (
        <div style={workbenchStyles.rowCard}>
          <p style={workbenchStyles.label}>
            No MealConnect pickups synced yet. Connect your MealConnect portal login or drop a
            Donation Pickup Report CSV to process incoming rescues here.
          </p>
          <div>
            <button
              type="button"
              style={primaryActionStyle()}
              onClick={launchMealConnectConnect}
              data-testid="connect-mealconnect-cta"
            >
              Connect / Import MealConnect
            </button>
          </div>
        </div>
      ) : (
        pickups.map((pickup) => {
          const isProcessed = processedIds.has(pickup.id);
          const isProcessing = processingPickupId === pickup.id;
          const siteLabel = pickup.donorSite || 'MealConnect Donor Site';
          const weightVal = weightsById[pickup.id] ?? String(pickup.quantityLb);
          const catVal = categoriesById[pickup.id] ?? inferSb1383Category(pickup.category);

          return (
            <div
              key={pickup.id}
              style={workbenchStyles.rowCard}
              data-testid={`mealconnect-pickup-${pickup.id}`}
            >
              <div style={workbenchStyles.rowTop}>
                <div>
                  <strong>{siteLabel}</strong>
                  <div style={workbenchStyles.label}>
                    {pickup.category} · {pickup.asOfDate}
                    {pickup.externalId ? ` · #${pickup.externalId}` : ''}
                  </div>
                </div>
                <div style={workbenchStyles.actionRow}>
                  <strong>
                    {pickup.quantityLb.toLocaleString('en-US')} {pickup.unitOfMeasure || 'lb'}
                  </strong>
                  <span style={workbenchStyles.label}>· {formatCurrency(pickup.totalValue)}</span>
                  {isProcessed ? (
                    <span
                      data-testid={`mealconnect-processed-pill-${pickup.id}`}
                      style={{
                        ...workbenchStyles.badge,
                        background: 'rgba(16, 185, 129, 0.16)',
                        border: '1px solid rgba(16, 185, 129, 0.45)',
                      }}
                    >
                      Processed
                    </span>
                  ) : null}
                </div>
              </div>

              {!isProcessed ? (
                <div style={workbenchStyles.formRow}>
                  <label style={workbenchStyles.fieldCol}>
                    <span style={workbenchStyles.label}>Process right here · Weight (lb)</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      aria-label={`Received weight for ${siteLabel}`}
                      style={workbenchStyles.input}
                      value={weightVal}
                      onChange={(e) =>
                        setWeightsById((prev) => ({ ...prev, [pickup.id]: e.target.value }))
                      }
                    />
                  </label>
                  <div style={workbenchStyles.fieldCol}>
                    <span style={workbenchStyles.label}>SB 1383 Category</span>
                    <CustomSelect
                      aria-label={`SB 1383 category for ${siteLabel}`}
                      options={SB1383_OPTIONS}
                      value={catVal}
                      onChange={(e) =>
                        setCategoriesById((prev) => ({
                          ...prev,
                          [pickup.id]: e.target.value as Sb1383CategoryKey,
                        }))
                      }
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isProcessing}
                    style={primaryActionStyle(isProcessing)}
                    data-testid={`process-pickup-${pickup.id}`}
                    onClick={() => handleSubmit(pickup)}
                  >
                    {isProcessing ? 'Processing...' : 'Process into Pantry & Scale'}
                  </button>
                </div>
              ) : null}
            </div>
          );
        })
      )}
    </section>
  );
}
