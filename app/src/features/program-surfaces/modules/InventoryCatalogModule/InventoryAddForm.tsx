import { useState, type CSSProperties, type FormEvent } from 'react';
import { Plus } from 'lucide-react';

import CustomSelect from '@components/ui/CustomSelect';
import { borders, colors, radius, typography } from '@styles/tokens';

import { directionLabel, type InventoryConfig, type InventoryDirection } from './inventoryModel';

export type InventoryAddFormProps = {
  config: InventoryConfig;
  disabled?: boolean;
  onAdd: (item: {
    name: string;
    quantity: number;
    unit: string;
    direction: InventoryDirection;
  }) => void;
};

const inputStyle: CSSProperties = {
  padding: '0.5rem 0.6rem',
  borderRadius: radius.md,
  border: borders.light,
  fontSize: typography.base,
  fontFamily: typography.family,
  color: colors.textPrimary,
  background: 'var(--ml-color-bg-surface, #ffffff)',
  outline: 'none',
};

export function InventoryAddForm({ config, disabled = false, onAdd }: InventoryAddFormProps) {
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState(config.unitLabel);
  const [direction, setDirection] = useState<InventoryDirection>(config.directions[0] ?? 'inbound');

  const qtyValue = Number(quantity);
  const canSubmit =
    !disabled && name.trim().length > 0 && Number.isFinite(qtyValue) && qtyValue > 0;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    onAdd({
      name: name.trim(),
      quantity: qtyValue,
      unit: unit.trim() || config.unitLabel,
      direction,
    });
    setName('');
    setQuantity('1');
    setUnit(config.unitLabel);
    setDirection(config.directions[0] ?? 'inbound');
  }

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="inventory-add-form"
      style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}
    >
      <input
        aria-label="Item name"
        placeholder="Item name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        disabled={disabled}
        style={{ ...inputStyle, flex: '2 1 140px' }}
      />
      <input
        aria-label="Quantity"
        type="number"
        min={1}
        value={quantity}
        onChange={(e) => setQuantity(e.target.value)}
        disabled={disabled}
        style={{ ...inputStyle, flex: '0 1 72px', width: 72 }}
      />
      <input
        aria-label="Unit"
        placeholder="unit"
        value={unit}
        onChange={(e) => setUnit(e.target.value)}
        disabled={disabled}
        style={{ ...inputStyle, flex: '1 1 90px' }}
      />
      {config.directions.length > 1 ? (
        <CustomSelect
          aria-label="Direction"
          value={direction}
          onChange={(e) => setDirection(e.target.value as InventoryDirection)}
          disabled={disabled}
          options={config.directions.map((d) => ({ value: d, label: directionLabel(d) }))}
          style={{ ...inputStyle, flex: '1 1 100px' }}
        />
      ) : null}
      <button
        type="submit"
        disabled={!canSubmit}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.3rem',
          padding: '0.5rem 0.9rem',
          borderRadius: radius.md,
          border: 'none',
          background: canSubmit ? colors.successTint12 : colors.overlay8,
          color: canSubmit ? colors.successDark : 'var(--ml-color-text-muted, #64748b)',
          fontSize: typography.base,
          fontWeight: typography.bold,
          fontFamily: typography.family,
          cursor: canSubmit ? 'pointer' : 'not-allowed',
        }}
      >
        <Plus size={15} aria-hidden />
        Add
      </button>
    </form>
  );
}
