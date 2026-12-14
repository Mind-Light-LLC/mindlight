/**
 * CampaignDocumentEditor — Full-screen rich-text document editor for campaigns.
 *
 * Google-Docs-level editor with:
 * - Full color picker (text, highlight)
 * - AI document generation
 * - Device preview (desktop, tablet, mobile)
 * - Data injection sidebar
 * - Image upload / paste / drag-drop
 * - Auto-save to Supabase
 * - Export to HTML
 */
import React, { useEffect, useState } from 'react';
import { useCampaignDocument } from './useCampaignDocument';
import { EDITOR_CSS } from './campaign-document-editor/constants';
import type { CampaignDoc, NonprofitDoc } from './campaign-document-editor/types';
import EditorTopBar from './campaign-document-editor/EditorTopBar';
import AiProgressBar from './campaign-document-editor/AiProgressBar';
import EditorBody from './campaign-document-editor/EditorBody';
import { neutralGlass } from '@styles/accentGlass';

interface CampaignDocumentEditorProps {
  campaign?: CampaignDoc;
  nonprofit?: NonprofitDoc;
  onClose?: () => void;
}

const CampaignDocumentEditor = ({ campaign, nonprofit, onClose }: CampaignDocumentEditorProps) => {
  const [showDataPanel, setShowDataPanel] = useState(false);
  const [showAiMenu, setShowAiMenu] = useState(false);

  // Inject CSS
  useEffect(() => {
    const id = 'campaign-doc-editor-styles';
    if (!document.getElementById(id)) {
      const style = document.createElement('style');
      style.id = id;
      style.textContent = EDITOR_CSS;
      document.head.appendChild(style);
    }
  }, []);

  const {
    editor,
    lastSaved,
    isSaving,
    saveError,
    isGenerating,
    generateProgress,
    previewDevice,
    setPreviewDevice,
    orgData,
    wordCount,
    showTableControls,
    handleManualSave,
    insertImage,
    insertImageFromUrl,
    insertDataBlock,
    generateDocument,
  } = useCampaignDocument(campaign, nonprofit);

  // Copy text
  const handleCopy = () => {
    if (!editor) return;
    navigator.clipboard.writeText(editor.getText());
  };

  // Export HTML
  const handleExport = () => {
    if (!editor) return;
    const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${campaign?.name || 'Campaign Document'}</title>
<style>
  body { font-family: Georgia, 'Times New Roman', serif; max-width: 800px; margin: 2rem auto; padding: 0 2rem; color: var(--ml-color-text-primary, #1a1a1a); line-height: 1.85; }
  h1, h2, h3 { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
  h1 { font-size: 2rem; font-weight: 800; }
  h2 { font-size: 1.4rem; border-bottom: 1px solid var(--ml-color-border-subtle, #eee); padding-bottom: 0.5rem; }
  img { max-width: 100%; border-radius: 8px; margin: 1rem 0; }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
  th, td { border: 1px solid var(--ml-color-border-subtle, #ddd); padding: 0.5rem 0.75rem; text-align: left; }
  th { background: rgba(37, 99, 235, 0.08); font-weight: 700; }
  blockquote { border-left: 4px solid var(--ml-color-text-primary, #2563EB); margin: 1rem 0; padding: 0.5rem 1rem; color: var(--ml-color-text-muted, #555); font-style: italic; }
  mark { padding: 0.1em 0.2em; border-radius: 2px; }
</style></head><body>${editor.getHTML()}</body></html>`;

    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(campaign?.name || 'campaign-document').replace(/\s+/g, '-').toLowerCase()}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tableActions: Array<[string, () => void]> = [
    ['Add Row', () => editor!.chain().focus().addRowAfter().run()],
    ['Add Col', () => editor!.chain().focus().addColumnAfter().run()],
    ['Del Row', () => editor!.chain().focus().deleteRow().run()],
    ['Del Col', () => editor!.chain().focus().deleteColumn().run()],
    ['Delete', () => editor!.chain().focus().deleteTable().run()],
  ];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        ...neutralGlass(),
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <EditorTopBar
        campaign={campaign}
        saveError={saveError}
        isSaving={isSaving}
        lastSaved={lastSaved}
        wordCount={wordCount}
        previewDevice={previewDevice}
        setPreviewDevice={setPreviewDevice}
        isGenerating={isGenerating}
        showAiMenu={showAiMenu}
        setShowAiMenu={setShowAiMenu}
        onGenerate={generateDocument}
        onManualSave={handleManualSave}
        onCopy={handleCopy}
        onExport={handleExport}
        showDataPanel={showDataPanel}
        setShowDataPanel={setShowDataPanel}
        onClose={onClose}
      />

      <AiProgressBar generateProgress={generateProgress} isGenerating={isGenerating} />

      <EditorBody
        editor={editor}
        onInsertImage={insertImage}
        onInsertImageUrl={insertImageFromUrl}
        showTableControls={showTableControls}
        tableActions={tableActions}
        previewDevice={previewDevice}
        showDataPanel={showDataPanel}
        orgData={orgData}
        campaign={campaign}
        onInsertDataBlock={insertDataBlock}
      />
    </div>
  );
};

export default CampaignDocumentEditor;
