import React from 'react';
import {
  X,
  Save,
  Type,
  Copy,
  FileDown,
  Sparkles,
  Monitor,
  Tablet,
  Smartphone,
  PanelRightOpen,
  PanelRightClose,
} from 'lucide-react';
import StatusPill from './StatusPill';
import ActionBtn from './ActionBtn';
import AiGenerateMenu from './AiGenerateMenu';
import type { CampaignDoc } from './types';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

interface EditorTopBarProps {
  campaign?: CampaignDoc;
  saveError: unknown;
  isSaving: boolean;
  lastSaved: Date | null;
  wordCount: number;
  previewDevice: string;
  // eslint-disable-next-line no-unused-vars
  setPreviewDevice: (device: string) => void;
  isGenerating: boolean;
  showAiMenu: boolean;
  // eslint-disable-next-line no-unused-vars
  setShowAiMenu: (show: boolean) => void;
  // eslint-disable-next-line no-unused-vars
  onGenerate: (style: string) => void;
  onManualSave: () => void;
  onCopy: () => void;
  onExport: () => void;
  showDataPanel: boolean;
  // eslint-disable-next-line no-unused-vars
  setShowDataPanel: (show: boolean) => void;
  onClose?: () => void;
}

const EditorTopBar = ({
  campaign,
  saveError,
  isSaving,
  lastSaved,
  wordCount,
  previewDevice,
  setPreviewDevice,
  isGenerating,
  showAiMenu,
  setShowAiMenu,
  onGenerate,
  onManualSave,
  onCopy,
  onExport,
  showDataPanel,
  setShowDataPanel,
  onClose,
}: EditorTopBarProps) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.5rem',
      padding: '0.6rem 1rem',
      ...neutralGlass(),
      borderBottom: '1px solid rgba(0,0,0,0.08)',
      flexShrink: 0,
    }}
  >
    {/* Title */}
    <div
      style={{
        width: '32px',
        height: '32px',
        borderRadius: '9px',
        background: 'linear-gradient(135deg, rgba(37, 99, 235,0.2), rgba(37, 99, 235,0.08))',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <Sparkles size={16} color="#2563EB" />
    </div>
    <div style={{ minWidth: 0 }}>
      <div
        style={{
          fontSize: '0.88rem',
          fontWeight: '800',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {campaign?.name || 'Campaign Document'}
      </div>
      <div style={{ fontSize: '0.66rem', color: '#999' }}>Document Editor</div>
    </div>

    <div style={{ flex: 1 }} />

    {/* Save status */}
    <StatusPill saveError={saveError} isSaving={isSaving} lastSaved={lastSaved} />

    {/* Word count */}
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.25rem',
        padding: '0.3rem 0.5rem',
        borderRadius: '7px',
        background: 'rgba(0,0,0,0.03)',
        fontSize: '0.68rem',
        fontWeight: '600',
        color: '#999',
        flexShrink: 0,
      }}
    >
      <Type size={11} /> {wordCount} words
    </div>

    {/* Device preview */}
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.1rem',
        padding: '0.2rem',
        borderRadius: '8px',
        background: 'rgba(0,0,0,0.03)',
        flexShrink: 0,
      }}
    >
      {[
        { key: 'desktop', icon: Monitor },
        { key: 'tablet', icon: Tablet },
        { key: 'mobile', icon: Smartphone },
      ].map(({ key, icon: Icon }) => (
        <button
          key={key}
          onClick={() => setPreviewDevice(key)}
          style={{
            width: '28px',
            height: '28px',
            borderRadius: '6px',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...(previewDevice === key ? accentGlass('#2563EB') : neutralGlass()),
            boxShadow: previewDevice === key ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
            cursor: 'pointer',
            transition: 'all 0.15s',
          }}
          title={`${key.charAt(0).toUpperCase() + key.slice(1)} view`}
        >
          <Icon
            size={14}
            color={
              previewDevice === key
                ? 'var(--ml-color-text-primary, #2563EB)'
                : 'var(--ml-color-text-muted, #aaa)'
            }
          />
        </button>
      ))}
    </div>

    {/* AI Generate */}
    <AiGenerateMenu
      isGenerating={isGenerating}
      showAiMenu={showAiMenu}
      setShowAiMenu={setShowAiMenu}
      onGenerate={onGenerate}
    />

    {/* Actions */}
    <ActionBtn icon={Save} label="Save" onClick={onManualSave} color="#3b82f6" />
    <ActionBtn icon={Copy} label="Copy" onClick={onCopy} />
    <ActionBtn icon={FileDown} label="Export" onClick={onExport} highlight />

    {/* Data panel toggle */}
    <button
      onClick={() => setShowDataPanel(!showDataPanel)}
      style={{
        width: '32px',
        height: '32px',
        borderRadius: '8px',
        background: showDataPanel ? 'rgba(37, 99, 235,0.1)' : 'rgba(0,0,0,0.04)',
        border: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        flexShrink: 0,
      }}
      title="Data Panel"
    >
      {showDataPanel ? (
        <PanelRightClose size={16} color="#2563EB" />
      ) : (
        <PanelRightOpen size={16} color="#888" />
      )}
    </button>

    {/* Close */}
    <button
      onClick={onClose}
      style={{
        width: '32px',
        height: '32px',
        borderRadius: '8px',
        background: 'rgba(0,0,0,0.04)',
        border: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        flexShrink: 0,
      }}
    >
      <X size={16} color="#888" />
    </button>
  </div>
);

export default EditorTopBar;
