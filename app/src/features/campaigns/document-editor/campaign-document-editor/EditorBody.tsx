import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { EditorContent } from '@tiptap/react';
import { Table as TableIcon } from 'lucide-react';
import DocumentToolbar from '../DocumentToolbar';
import DataSidebar from '../DataSidebar';
import { DEVICE_WIDTHS } from './constants';
import type { CampaignDoc, EditorInstance } from './types';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

interface EditorBodyProps {
  editor: EditorInstance;
  onInsertImage: () => void;
  onInsertImageUrl: () => void;
  showTableControls: boolean;
  tableActions: Array<[string, () => void]>;
  previewDevice: string;
  showDataPanel: boolean;
  orgData: unknown;
  campaign?: CampaignDoc;
  // eslint-disable-next-line no-unused-vars
  onInsertDataBlock: (type: unknown, data: unknown) => void;
}

const EditorBody = ({
  editor,
  onInsertImage,
  onInsertImageUrl,
  showTableControls,
  tableActions,
  previewDevice,
  showDataPanel,
  orgData,
  campaign,
  onInsertDataBlock,
}: EditorBodyProps) => (
  <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
    {/* Main editor area */}
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Toolbar */}
      <div
        style={{
          ...neutralGlass(),
          borderBottom: '1px solid rgba(0,0,0,0.06)',
          flexShrink: 0,
        }}
      >
        <DocumentToolbar
          editor={editor}
          onInsertImage={onInsertImage}
          onInsertImageUrl={onInsertImageUrl}
        />

        {/* Table controls */}
        {showTableControls && (
          <div
            style={{
              display: 'flex',
              gap: '0.5rem',
              padding: '0.4rem 1rem',
              background: 'rgba(52,152,219,0.04)',
              borderTop: '1px solid rgba(52,152,219,0.1)',
            }}
          >
            <span
              style={{
                fontSize: '0.65rem',
                fontWeight: '700',
                color: 'var(--ml-color-text-primary, #3498DB)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
                marginRight: '0.5rem',
              }}
            >
              <TableIcon size={11} /> TABLE:
            </span>
            {tableActions.map(([label, action]) => (
              <button
                key={label}
                onMouseDown={(e) => {
                  e.preventDefault();
                  action();
                }}
                style={{
                  padding: '0.2rem 0.6rem',
                  ...neutralGlass(),
                  border: '1px solid rgba(0,0,0,0.1)',
                  borderRadius: '5px',
                  fontSize: '0.65rem',
                  fontWeight: '600',
                  cursor: 'pointer',
                  color: 'var(--ml-color-text-muted, #444)',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Canvas */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '1.5rem 1rem',
          display: 'flex',
          justifyContent: 'center',
          ...(previewDevice !== 'desktop' ? accentGlass('#2563EB') : neutralGlass()),
        }}
      >
        <div
          style={{
            ...neutralGlass(),
            borderRadius: previewDevice !== 'desktop' ? '16px' : '12px',
            boxShadow:
              previewDevice !== 'desktop'
                ? '0 4px 30px rgba(0,0,0,0.15), 0 0 0 8px rgba(0,0,0,0.05)'
                : '0 2px 12px rgba(0,0,0,0.06)',
            minHeight: '800px',
            width: DEVICE_WIDTHS[previewDevice],
            maxWidth: '100%',
            transition: 'width 0.3s ease, box-shadow 0.3s ease',
            overflow: 'hidden',
          }}
        >
          {/* Device frame header for mobile/tablet */}
          {previewDevice !== 'desktop' && (
            <div
              style={{
                height: '28px',
                ...neutralGlass(),
                borderBottom: '1px solid rgba(0,0,0,0.06)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.3rem',
              }}
            >
              <div
                style={{
                  width: '50px',
                  height: '4px',
                  borderRadius: '2px',
                  ...neutralGlass(),
                }}
              />
            </div>
          )}
          <div className="campaign-doc-editor">
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>
    </div>

    {/* ═══════════ DATA SIDEBAR ═══════════ */}
    <AnimatePresence>
      {showDataPanel && (
        <motion.div
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 260, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={{ duration: 0.2 }}
          style={{
            ...neutralGlass(),
            borderLeft: '1px solid rgba(0,0,0,0.06)',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          <DataSidebar orgData={orgData} campaign={campaign} onInsert={onInsertDataBlock} />
        </motion.div>
      )}
    </AnimatePresence>
  </div>
);

export default EditorBody;
