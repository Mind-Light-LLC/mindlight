import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { BudgetAlignmentNotice } from './line-items/BudgetAlignmentNotice';
import { BudgetSummary } from './line-items/BudgetSummary';
import { EmptyLineItemsState } from './line-items/EmptyLineItemsState';
import { LineItemCard } from './line-items/LineItemCard';
import { LineItemsHeader } from './line-items/LineItemsHeader';
import {
  calculateLineItemBudget,
  createEmptyLineItem,
  createSuggestedLineItems,
} from './line-items/lineItemUtils';
import type { CampaignLineItem, CampaignLineItemsFormData } from './line-items/types';
import { accentGlass } from '@styles/accentGlass';

type Props<T extends CampaignLineItemsFormData> = {
  formData: T;
  setFormData: Dispatch<SetStateAction<T>>;
  loading?: boolean;
};

function StepLineItems<T extends CampaignLineItemsFormData>({
  formData,
  setFormData,
  loading = false,
}: Props<T>) {
  const [expandedItem, setExpandedItem] = useState<string | null>(null);
  const items = useMemo(() => formData.lineItems || [], [formData.lineItems]);

  const budget = useMemo(
    () => calculateLineItemBudget(items, formData.goal),
    [formData.goal, items],
  );

  const updateItems = (newItems: CampaignLineItem[]) => {
    setFormData((prev) => ({ ...prev, lineItems: newItems }) as T);
  };

  const addItem = () => {
    const newItem = createEmptyLineItem();
    updateItems([...items, newItem]);
    setExpandedItem(newItem.id);
  };

  const removeItem = (id: string) => {
    updateItems(items.filter((item) => item.id !== id));
    if (expandedItem === id) setExpandedItem(null);
  };

  const updateItem = (id: string, field: keyof CampaignLineItem, value: string) => {
    updateItems(
      items.map((item) => {
        if (item.id !== id) return item;
        if (field === 'category') {
          return {
            ...item,
            category: value,
            categoryOther: value === 'other' ? item.categoryOther || '' : '',
          };
        }
        return { ...item, [field]: value };
      }),
    );
  };

  const useSuggestedItems = () => {
    updateItems(createSuggestedLineItems(formData.campaignType));
  };

  return (
    <motion.div
      key="step-line-items"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
    >
      <LineItemsHeader loading={loading} />

      {items.length > 0 && <BudgetSummary budget={budget} />}

      {items.length === 0 && (
        <EmptyLineItemsState onAddItem={addItem} onUseSuggestedItems={useSuggestedItems} />
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <AnimatePresence>
          {items.map((item, index) => (
            <LineItemCard
              key={item.id}
              item={item}
              index={index}
              expanded={expandedItem === item.id}
              onToggle={() => setExpandedItem(expandedItem === item.id ? null : item.id)}
              onRemove={removeItem}
              onUpdate={updateItem}
            />
          ))}
        </AnimatePresence>
      </div>

      {items.length > 0 && (
        <motion.button
          type="button"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          onClick={addItem}
          style={{
            width: '100%',
            padding: '0.7rem',
            marginTop: '0.75rem',
            border: '1px dashed rgba(0,0,0,0.12)',
            borderRadius: '12px',
            ...accentGlass('#2563EB'),
            cursor: 'pointer',
            fontSize: '0.78rem',
            fontWeight: '600',
            color: 'var(--ml-color-text-muted, #555)',
            fontFamily: 'inherit',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.4rem',
            transition: 'all 0.2s',
          }}
        >
          <Plus size={15} /> Add Another Need
        </motion.button>
      )}

      <BudgetAlignmentNotice budget={budget} hasItems={items.length > 0} />
    </motion.div>
  );
}

export default StepLineItems;
