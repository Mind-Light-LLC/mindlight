import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { LINE_ITEM_CATEGORIES, PRIORITY_OPTIONS } from './lineItemCatalog';
import { LineItemExpandedForm } from './LineItemExpandedForm';
import { formatLineItemCurrency, getLineItemTotal } from './lineItemUtils';
import type { CampaignLineItem, UpdateLineItem } from './types';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

type Props = {
  item: CampaignLineItem;
  index: number;
  expanded: boolean;
  onToggle: () => void;
  onRemove: (id: string) => void;
  onUpdate: UpdateLineItem;
};

export function LineItemCard({ item, index, expanded, onToggle, onRemove, onUpdate }: Props) {
  const itemTotal = getLineItemTotal(item);
  const category =
    LINE_ITEM_CATEGORIES.find((candidate) => candidate.id === item.category) ||
    LINE_ITEM_CATEGORIES[7];
  const priority =
    PRIORITY_OPTIONS.find((candidate) => candidate.id === item.priority) || PRIORITY_OPTIONS[1];
  const CategoryIcon = category.icon;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10, height: 0 }}
      style={{
        border: `1px solid ${expanded ? 'rgba(37, 99, 235,0.3)' : 'var(--ml-color-text-primary, #eee)'}`,
        borderRadius: '14px',
        overflow: 'hidden',
        ...(expanded ? accentGlass('#2563EB') : neutralGlass()),
        transition: 'border-color 0.2s, background 0.2s',
      }}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onToggle}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') onToggle();
        }}
        style={{
          display: 'grid',
          gridTemplateColumns: '28px 1fr 100px auto',
          alignItems: 'center',
          gap: '0.6rem',
          padding: '0.75rem 1rem',
          cursor: 'pointer',
        }}
      >
        <div
          style={{
            width: '28px',
            height: '28px',
            borderRadius: '8px',
            background: `${category.color}15`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <CategoryIcon size={14} color={category.color} />
        </div>

        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: '0.82rem',
              fontWeight: '600',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {item.name || `Item ${index + 1}`}
          </div>
          <div style={{ fontSize: '0.65rem', color: '#999' }}>
            {formatLineItemCurrency(Number.parseFloat(String(item.unitCost)) || 0)} x{' '}
            {item.quantity || 0} - {priority.label}
          </div>
        </div>

        <div
          style={{
            textAlign: 'right',
            fontSize: '0.85rem',
            fontWeight: '700',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
          }}
        >
          {formatLineItemCurrency(itemTotal)}
        </div>

        <motion.div animate={{ rotate: expanded ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown size={16} color="#888" />
        </motion.div>
      </div>

      <AnimatePresence>
        {expanded && (
          <LineItemExpandedForm
            item={item}
            itemTotal={itemTotal}
            onRemove={onRemove}
            onUpdate={onUpdate}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}
