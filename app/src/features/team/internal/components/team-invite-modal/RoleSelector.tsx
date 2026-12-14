import React from 'react';
import { motion } from 'framer-motion';
import { Shield } from 'lucide-react';
import { ROLE_OPTIONS } from './constants';

type RoleOption = (typeof ROLE_OPTIONS)[number];

interface RoleSelectorProps {
  selectedRole: string;
  setSelectedRole: (role: string) => void;
  /** Roles the current actor may assign; defaults to the full catalog. */
  options?: readonly RoleOption[];
}

const RoleSelector = ({
  selectedRole,
  setSelectedRole,
  options = ROLE_OPTIONS,
}: RoleSelectorProps) => {
  return (
    <div>
      <label
        style={{
          display: 'block',
          fontSize: '0.75rem',
          fontWeight: '700',
          color: 'var(--ml-color-text-muted, #888)',
          marginBottom: '0.5rem',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}
      >
        <Shield
          size={12}
          style={{ display: 'inline', verticalAlign: 'middle', marginRight: '0.3rem' }}
        />
        Assign Role
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
        {options.map((role) => (
          <motion.button
            key={role.id}
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setSelectedRole(role.id)}
            style={{
              padding: '0.7rem 0.8rem',
              borderRadius: '10px',
              border:
                selectedRole === role.id ? `2px solid ${role.color}` : '2px solid rgba(0,0,0,0.06)',
              background:
                selectedRole === role.id ? `${role.color}08` : 'var(--ml-glass-surface-bg)',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'all 0.15s',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '0.2rem',
              }}
            >
              <div
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: role.color,
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontSize: '0.8rem',
                  fontWeight: '700',
                  color: selectedRole === role.id ? role.color : 'var(--ml-color-text-primary)',
                }}
              >
                {role.label}
              </span>
            </div>
            <div
              style={{
                fontSize: '0.65rem',
                color: 'var(--ml-color-text-muted, #999)',
                marginLeft: '1.1rem',
              }}
            >
              {role.description}
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
};

export default RoleSelector;
