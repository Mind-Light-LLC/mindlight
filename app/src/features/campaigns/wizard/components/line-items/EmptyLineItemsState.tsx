import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Package, Plus, Sparkles } from 'lucide-react';

type Props = {
  onAddItem: () => void;
  onUseSuggestedItems: () => void;
};

export function EmptyLineItemsState({ onAddItem, onUseSuggestedItems }: Props) {
  return (
    <div
      style={{
        padding: '2rem',
        textAlign: 'center',
        background: 'rgba(0,0,0,0.02)',
        border: '2px dashed rgba(0,0,0,0.08)',
        borderRadius: '16px',
        marginBottom: '1rem',
      }}
    >
      <Package size={36} color="#ccc" style={{ marginBottom: '0.75rem' }} />
      <p
        style={{
          fontSize: '0.85rem',
          fontWeight: '600',
          color: 'var(--ml-color-text-muted, #666)',
          marginBottom: '0.25rem',
        }}
      >
        No campaign needs yet
      </p>
      <p
        style={{
          fontSize: '0.72rem',
          color: '#999',
          marginBottom: '1.25rem',
          maxWidth: '360px',
          margin: '0 auto 1.25rem',
        }}
      >
        Define the specific needs this campaign is funding. Each one has a unit cost and quantity so
        donors can see exactly what their money supports.
      </p>

      <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
        <EmptyActionButton
          border="1px dashed rgba(37, 99, 235,0.4)"
          background="rgba(37, 99, 235,0.04)"
          color="#B8860B"
          onClick={onUseSuggestedItems}
        >
          <Sparkles size={14} /> Use Suggested Items
        </EmptyActionButton>

        <EmptyActionButton
          border="1px solid var(--ml-color-border-subtle, #e5e7eb)"
          background="#fff"
          color="var(--ml-color-text-primary, #374151)"
          onClick={onAddItem}
        >
          <Plus size={14} /> Add Custom Item
        </EmptyActionButton>
      </div>
    </div>
  );
}

type EmptyActionButtonProps = {
  border: string;
  background: string;
  color: string;
  onClick: () => void;
  children: ReactNode;
};

function EmptyActionButton({
  border,
  background,
  color,
  onClick,
  children,
}: EmptyActionButtonProps) {
  return (
    <motion.button
      type="button"
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      style={{
        padding: '0.65rem 1.1rem',
        border,
        borderRadius: '10px',
        background,
        cursor: 'pointer',
        fontSize: '0.78rem',
        fontWeight: '600',
        color,
        fontFamily: 'inherit',
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
      }}
    >
      {children}
    </motion.button>
  );
}
