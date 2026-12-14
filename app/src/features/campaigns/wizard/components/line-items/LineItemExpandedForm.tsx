import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { DollarSign, Trash2 } from 'lucide-react';
import { LINE_ITEM_CATEGORIES, PRIORITY_OPTIONS } from './lineItemCatalog';
import { fieldLabelStyle, inputStyle, smallInputStyle } from './lineItemStyles';
import { formatLineItemCurrency } from './lineItemUtils';
import type { CampaignLineItem, UpdateLineItem } from './types';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

type Props = {
  item: CampaignLineItem;
  itemTotal: number;
  onRemove: (id: string) => void;
  onUpdate: UpdateLineItem;
};

export function LineItemExpandedForm({ item, itemTotal, onRemove, onUpdate }: Props) {
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.25 }}
      style={{ overflow: 'hidden' }}
    >
      <div
        style={{
          padding: '0 1rem 1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
        }}
      >
        <TextField
          label="Item Name"
          required
          placeholder="e.g., Bus tickets for field trip"
          value={item.name}
          onChange={(value) => onUpdate(item.id, 'name', value)}
        />

        <div>
          <FieldLabel>Description</FieldLabel>
          <textarea
            placeholder="What is this item and why is it needed?"
            value={item.description || ''}
            onChange={(event) => onUpdate(item.id, 'description', event.target.value)}
            rows={2}
            style={{
              ...inputStyle,
              fontSize: '0.78rem',
              resize: 'vertical',
            }}
          />
        </div>

        <CostQuantityRow item={item} itemTotal={itemTotal} onUpdate={onUpdate} />
        <CategorySelector item={item} onUpdate={onUpdate} />

        {item.category === 'other' && (
          <TextField
            label="Custom Category"
            placeholder="e.g., curriculum, emergency support"
            value={item.categoryOther || ''}
            onChange={(value) => onUpdate(item.id, 'categoryOther', value)}
          />
        )}

        <PrioritySelector item={item} onUpdate={onUpdate} />

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onRemove(item.id)}
            style={{
              padding: '0.4rem 0.8rem',
              border: '1px solid rgba(239,68,68,0.2)',
              borderRadius: '8px',
              background: 'rgba(239,68,68,0.04)',
              cursor: 'pointer',
              fontSize: '0.72rem',
              fontWeight: '600',
              color: '#ef4444',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              fontFamily: 'inherit',
            }}
          >
            <Trash2 size={12} /> Remove Need
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
}

function CostQuantityRow({
  item,
  itemTotal,
  onUpdate,
}: {
  item: CampaignLineItem;
  itemTotal: number;
  onUpdate: UpdateLineItem;
}) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
      <div>
        <FieldLabel required>Unit Cost</FieldLabel>
        <div style={{ position: 'relative' }}>
          <DollarSign
            size={13}
            color="#999"
            style={{
              position: 'absolute',
              left: '0.5rem',
              top: '50%',
              transform: 'translateY(-50%)',
            }}
          />
          <input
            type="number"
            placeholder="0.00"
            value={item.unitCost}
            onChange={(event) => onUpdate(item.id, 'unitCost', event.target.value)}
            min="0"
            step="0.01"
            style={{ ...smallInputStyle, paddingLeft: '1.5rem' }}
          />
        </div>
      </div>
      <div>
        <FieldLabel>Quantity</FieldLabel>
        <input
          type="number"
          value={item.quantity}
          onChange={(event) => onUpdate(item.id, 'quantity', event.target.value)}
          min="1"
          style={smallInputStyle}
        />
      </div>
      <div>
        <FieldLabel>Line Total</FieldLabel>
        <div
          style={{
            padding: '0.55rem 0.75rem',
            ...accentGlass('#2563EB'),
            border: '1px solid var(--ml-color-border-subtle, #e5e7eb)',
            borderRadius: '8px',
            fontSize: '0.85rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
          }}
        >
          {formatLineItemCurrency(itemTotal)}
        </div>
      </div>
    </div>
  );
}

function CategorySelector({
  item,
  onUpdate,
}: {
  item: CampaignLineItem;
  onUpdate: UpdateLineItem;
}) {
  return (
    <div>
      <FieldLabel>Category</FieldLabel>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
        {LINE_ITEM_CATEGORIES.map((category) => {
          const selected = item.category === category.id;
          const Icon = category.icon;
          return (
            <motion.button
              key={category.id}
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onUpdate(item.id, 'category', category.id)}
              style={{
                padding: '0.3rem 0.55rem',
                borderRadius: '16px',
                border: `1.5px solid ${selected ? category.color : 'var(--ml-color-text-primary, #e5e7eb)'}`,
                ...(selected ? accentGlass('#2563EB') : neutralGlass()),
                cursor: 'pointer',
                fontSize: '0.68rem',
                fontWeight: '600',
                color: selected ? category.color : 'var(--ml-color-text-muted, #666)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem',
                fontFamily: 'inherit',
                transition: 'all 0.15s',
              }}
            >
              <Icon size={11} /> {category.label}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

function PrioritySelector({
  item,
  onUpdate,
}: {
  item: CampaignLineItem;
  onUpdate: UpdateLineItem;
}) {
  return (
    <div>
      <FieldLabel>Priority</FieldLabel>
      <div style={{ display: 'flex', gap: '0.4rem' }}>
        {PRIORITY_OPTIONS.map((priority) => {
          const selected = item.priority === priority.id;
          const Icon = priority.icon;
          return (
            <motion.button
              key={priority.id}
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onUpdate(item.id, 'priority', priority.id)}
              style={{
                padding: '0.35rem 0.7rem',
                borderRadius: '8px',
                border: `1.5px solid ${selected ? priority.color : 'var(--ml-color-text-primary, #e5e7eb)'}`,
                ...(selected ? accentGlass('#2563EB') : neutralGlass()),
                cursor: 'pointer',
                fontSize: '0.72rem',
                fontWeight: '600',
                color: selected ? priority.color : '#888',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontFamily: 'inherit',
                transition: 'all 0.15s',
              }}
            >
              <Icon size={12} /> {priority.label}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

function TextField({
  label,
  required = false,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  required?: boolean;
  placeholder: string;
  value: string | number;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <FieldLabel required={required}>{label}</FieldLabel>
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        style={inputStyle}
      />
    </div>
  );
}

function FieldLabel({ children, required = false }: { children: ReactNode; required?: boolean }) {
  return (
    <label style={fieldLabelStyle}>
      {children} {required && <span style={{ color: '#ef4444' }}>*</span>}
    </label>
  );
}
