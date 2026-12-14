import React from 'react';
import { Tag, Plus, Trash2 } from 'lucide-react';

import { FONT, CUSTOM_FIELDS } from './constants';
import SettingsSection from './SettingsSection';

const CustomFieldsSection = () => {
  return (
    <SettingsSection icon={Tag} title="Custom Fields">
      <p
        style={{
          margin: 0,
          marginBottom: '1rem',
          fontSize: '0.8rem',
          color: 'var(--ml-color-text-muted, #666)',
          fontFamily: FONT,
          lineHeight: '1.5',
        }}
      >
        Add custom data fields to your volunteer intake form.
      </p>
      <div
        style={{
          border: '1px solid rgba(0,0,0,0.06)',
          borderRadius: '12px',
          overflow: 'hidden',
        }}
      >
        {/* Table Header */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '2fr 1fr 0.8fr 40px',
            padding: '0.6rem 1rem',
            background: 'rgba(0,0,0,0.02)',
            borderBottom: '1px solid rgba(0,0,0,0.06)',
            fontSize: '0.7rem',
            fontWeight: '700',
            color: '#888',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            fontFamily: FONT,
          }}
        >
          <span>Field Name</span>
          <span>Type</span>
          <span>Required</span>
          <span></span>
        </div>
        {CUSTOM_FIELDS.map((field, idx) => (
          <div
            key={field.id}
            style={{
              display: 'grid',
              gridTemplateColumns: '2fr 1fr 0.8fr 40px',
              alignItems: 'center',
              padding: '0.75rem 1rem',
              borderBottom: idx < CUSTOM_FIELDS.length - 1 ? '1px solid rgba(0,0,0,0.04)' : 'none',
              fontSize: '0.85rem',
              fontFamily: FONT,
            }}
          >
            <span style={{ fontWeight: '600', color: 'var(--ml-color-text-primary, #1a1a1a)' }}>
              {field.name}
            </span>
            <span
              style={{
                fontSize: '0.75rem',
                color: '#888',
                background: 'rgba(0,0,0,0.04)',
                padding: '0.2rem 0.6rem',
                borderRadius: '6px',
                display: 'inline-flex',
                width: 'fit-content',
                fontWeight: '600',
              }}
            >
              {field.type}
            </span>
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: '700',
                color: field.required ? 'var(--ml-accent-volunteers, #7c3aed)' : '#ccc',
                textTransform: 'uppercase',
              }}
            >
              {field.required ? 'Required' : 'Optional'}
            </span>
            <button
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: '#ccc',
                padding: '4px',
                display: 'flex',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = '#ef4444';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = '#ccc';
              }}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
      <button
        style={{
          marginTop: '0.75rem',
          padding: '0.5rem 1rem',
          background: 'var(--ml-glass-surface-bg, #fff)',
          color: 'var(--ml-accent-volunteers, #7c3aed)',
          border: '1px dashed rgba(124,58,237,0.3)',
          borderRadius: '10px',
          fontSize: '0.8rem',
          fontWeight: '700',
          cursor: 'pointer',
          fontFamily: FONT,
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          transition: 'all 0.15s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'rgba(124,58,237,0.05)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = '#fff';
        }}
      >
        <Plus size={14} /> Add Custom Field
      </button>
    </SettingsSection>
  );
};

export default CustomFieldsSection;
