import React from 'react';
import { Cloud, Upload } from 'lucide-react';

interface ImportModeTabsProps {
  importMode: string;
  onSelectMode: (mode: string) => void;
}

export const ImportModeTabs = ({ importMode, onSelectMode }: ImportModeTabsProps) => (
  <div
    style={{
      display: 'flex',
      gap: '0.5rem',
      marginBottom: '1.5rem',
      padding: '0.3rem',
      background: '#f5f5f5',
      borderRadius: '10px',
      width: 'fit-content',
    }}
  >
    <button
      onClick={() => onSelectMode('crm')}
      style={{
        padding: '0.55rem 1.1rem',
        borderRadius: '8px',
        border: 'none',
        background: importMode === 'crm' ? '#fff' : 'transparent',
        boxShadow: importMode === 'crm' ? '0 2px 8px rgba(0,0,0,0.08)' : 'none',
        fontWeight: importMode === 'crm' ? '800' : '600',
        color: importMode === 'crm' ? '#000' : '#888',
        fontSize: '0.85rem',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
      }}
    >
      <Cloud size={14} /> CRM Sync
    </button>
    <button
      onClick={() => onSelectMode('csv')}
      style={{
        padding: '0.55rem 1.1rem',
        borderRadius: '8px',
        border: 'none',
        background: importMode === 'csv' ? '#fff' : 'transparent',
        boxShadow: importMode === 'csv' ? '0 2px 8px rgba(0,0,0,0.08)' : 'none',
        fontWeight: importMode === 'csv' ? '800' : '600',
        color: importMode === 'csv' ? '#000' : '#888',
        fontSize: '0.85rem',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
      }}
    >
      <Upload size={14} /> CSV Upload
    </button>
  </div>
);
