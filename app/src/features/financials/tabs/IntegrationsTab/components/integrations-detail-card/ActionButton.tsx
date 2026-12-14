import React from 'react';
import { motion } from 'framer-motion';
import { type LucideIcon } from 'lucide-react';

/* ──────────────────────────────────────────────────────────────
 *  Reusable ActionButton (keeps ExpandedContent compact)
 * ────────────────────────────────────────────────────────────── */
export interface ActionButtonProps {
  onClick: React.MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  bg: string;
  color: string;
  border?: string;
  cursor?: string;
  icon: LucideIcon;
  iconClass?: string;
  label: string;
}

export const ActionButton = ({
  onClick,
  disabled,
  bg,
  color,
  border,
  cursor,
  icon: Icon,
  iconClass,
  label,
}: ActionButtonProps) => (
  <motion.button
    whileHover={disabled ? {} : { scale: 1.02 }}
    whileTap={disabled ? {} : { scale: 0.98 }}
    onClick={onClick}
    disabled={disabled}
    style={{
      padding: '0.55rem 0.8rem',
      borderRadius: '10px',
      border: border || 'none',
      background: bg,
      color,
      fontSize: '0.7rem',
      fontWeight: '700',
      cursor: cursor || (disabled ? 'not-allowed' : 'pointer'),
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '0.35rem',
    }}
  >
    <Icon size={11} className={iconClass} /> {label}
  </motion.button>
);
