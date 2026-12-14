import { Upload } from 'lucide-react';
import { GoogleSheetsIcon, ImportMode } from './shared';

interface ModeTabsProps {
  importMode: ImportMode;
  onSelect: (mode: ImportMode) => void;
}

export function ModeTabs({ importMode, onSelect }: ModeTabsProps) {
  const tabs = [
    { id: 'csv', label: 'File Upload', icon: <Upload size={14} /> },
    { id: 'google', label: 'Google Sheets', icon: <GoogleSheetsIcon /> },
  ] as const;

  return (
    <div
      style={{
        display: 'flex',
        gap: '0.5rem',
        marginBottom: '1.5rem',
        padding: '0.3rem',
        background: 'var(--ml-glass-surface-bg, #f5f5f5)',
        borderRadius: '10px',
        width: 'fit-content',
      }}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onSelect(tab.id)}
          style={{
            padding: '0.55rem 1.1rem',
            borderRadius: '8px',
            border: 'none',
            background: importMode === tab.id ? 'var(--ml-glass-surface-bg, #fff)' : 'transparent',
            boxShadow: importMode === tab.id ? '0 2px 8px rgba(0,0,0,0.08)' : 'none',
            fontWeight: importMode === tab.id ? '800' : '600',
            color: importMode === tab.id ? 'var(--ml-color-text-primary, #000)' : '#888',
            fontSize: '0.85rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          {tab.icon} {tab.label}
        </button>
      ))}
    </div>
  );
}
