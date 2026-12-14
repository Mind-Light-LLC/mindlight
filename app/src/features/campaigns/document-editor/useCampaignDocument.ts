import { useState, useEffect, useRef, useCallback } from 'react';
import { useEditor } from '@tiptap/react';
import { campaignsApi, uploadWorkspaceFile } from '@api';
import { api, intelligenceApi } from '@api';
import {
  createCampaignEditorExtensions,
  campaignEditorProps,
} from './use-campaign-document/editorConfig';
import {
  buildCampaignDraftPrompt,
  campaignDraftCardToHtml,
} from './use-campaign-document/generation';
import { buildDataBlockHtml } from './use-campaign-document/dataBlocks';
import { externalizeInlineImages } from './externalizeInlineImages';
import { usePromptDialog } from '@components/ui/PromptDialog';

/**
 * useCampaignDocument — Full-featured TipTap editor hook for campaign documents.
 *
 * Features:
 * - Rich-text editing with full formatting
 * - Image drag-drop, paste, upload
 * - Auto-save to Supabase
 * - AI document generation via Phil
 * - Live data injection from other platform tables
 * - Device preview modes
 */
export const useCampaignDocument = (campaign, nonprofit) => {
  const promptDialog = usePromptDialog();
  const [lastSaved, setLastSaved] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateProgress, setGenerateProgress] = useState('');
  const [previewDevice, setPreviewDevice] = useState('desktop'); // desktop | tablet | mobile
  const [orgData, setOrgData] = useState(null);
  const autoSaveTimer = useRef(null);
  const contentRef = useRef('');
  // data: URL -> stored URL, for this authoring session. The editor keeps its
  // inline copy, so without this every autosave would re-upload the same bytes.
  const inlineImageCache = useRef(new Map<string, string>());

  // ── TipTap Editor ──
  const editor = useEditor({
    extensions: createCampaignEditorExtensions(),
    content: '',
    editorProps: campaignEditorProps,
  });

  // ── Track content changes for auto-save ──
  useEffect(() => {
    if (!editor) return undefined;
    const handler = () => {
      const html = editor.getHTML();
      contentRef.current = html;
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = setTimeout(() => saveDocument(html), 3000);
    };
    editor.on('update', handler);
    return () => {
      editor.off('update', handler);
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, campaign?.id]);

  // ── Load saved content when campaign changes ──
  useEffect(() => {
    if (!editor || !campaign?.id) return;
    setIsLoaded(false);
    try {
      const saved = campaign.document_content?.html || '';
      editor.commands.setContent(saved || '', { emitUpdate: false });
      contentRef.current = editor.getHTML();
      setIsLoaded(true);
    } catch (e) {
      console.error('Failed to load document content:', e);
      editor.commands.setContent('', { emitUpdate: false });
      setIsLoaded(true);
    }
  }, [editor, campaign?.id, campaign?.document_content]);

  // ── Load org data for data injection ──
  // Latched so the loader keys on the org id alone. Depending on the whole
  // `nonprofit` object would refire eight parallel queries every time the caller
  // handed down a new object identity for the same organization.
  const nonprofitRef = useRef(nonprofit);
  nonprofitRef.current = nonprofit;
  const nonprofitId = nonprofit?.id;

  useEffect(() => {
    if (!nonprofitId) return;
    const loadOrgData = async () => {
      try {
        const [outputs, strategy, goals, programs, donations, grants, events, team] =
          await Promise.all([
            api
              .list('nonprofit_outputs', { nonprofit_id: nonprofitId })
              .catch(() => ({ data: [] })),
            api
              .list('nonprofit_strategy', { nonprofit_id: nonprofitId })
              .catch(() => ({ data: [] })),
            api.list('nonprofit_goals', { nonprofit_id: nonprofitId }).catch(() => ({ data: [] })),
            api
              .list('nonprofit_programs', { nonprofit_id: nonprofitId })
              .catch(() => ({ data: [] })),
            api.list('donations', { nonprofit_id: nonprofitId }).catch(() => ({ data: [] })),
            api
              .list('nonprofit_grant_applications', { nonprofit_id: nonprofitId })
              .catch(() => ({ data: [] })),
            api.list('nonprofit_events', { nonprofit_id: nonprofitId }).catch(() => ({ data: [] })),
            api
              .list(
                'nonprofit_team',
                { nonprofit_id: nonprofitId },
                { select: '*, profiles(full_name, avatar_url)' },
              )
              .catch(() => ({ data: [] })),
          ]);

        const current = nonprofitRef.current;
        setOrgData({
          mission: current?.mission || '',
          vision: current?.vision || '',
          outputs: outputs.data || [],
          strategy: strategy.data || [],
          goals: goals.data || [],
          programs: programs.data || [],
          donations: donations.data || [],
          grants: grants.data || [],
          events: events.data || [],
          team: team.data || [],
          nonprofit: current,
        });
      } catch (e) {
        console.error('Failed to load org data:', e);
      }
    };
    loadOrgData();
  }, [nonprofitId]);

  // ── Save to Supabase ──
  const saveDocument = useCallback(
    async (html) => {
      if (!campaign?.id || !html) return;
      setIsSaving(true);
      setSaveError(null);
      try {
        // Inline `data:` images go to storage before the row is written, so
        // `campaigns.document_content` never carries base64. See
        // ./externalizeInlineImages for why this happens on save rather than at
        // insert, and why it fails soft.
        let persisted = html;
        if (nonprofitId) {
          const externalized = await externalizeInlineImages(
            html,
            async (file) => {
              const uploaded = await uploadWorkspaceFile({
                nonprofitId,
                file,
                source: 'campaign_document',
                title: file.name,
              });
              return uploaded.data?.publicUrl ?? null;
            },
            inlineImageCache.current,
          );
          persisted = externalized.html;
        }

        const { error } = await campaignsApi.update(campaign.id, {
          document_content: {
            html: persisted,
            updated_at: new Date().toISOString(),
            word_count: persisted
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .split(' ')
              .filter((w) => w.length > 0).length,
          },
          updated_at: new Date().toISOString(),
        });
        // @api never throws: a failed write returns here with `error` set and
        // `data` null. Advancing lastSaved on that path told the author their
        // work was safe when the row never changed. Surface the failure and
        // leave lastSaved where it was.
        if (error) {
          console.error('Document auto-save error:', error);
          setSaveError('Failed to save');
          return;
        }
        setLastSaved(new Date());
      } catch (e) {
        console.error('Document auto-save error:', e);
        setSaveError('Failed to save');
      } finally {
        setIsSaving(false);
      }
    },
    // nonprofitId is read when externalizing inline images. Without it here the
    // callback would keep whichever org was current at first render, and an org
    // switch would upload into the previous workspace.
    [campaign?.id, nonprofitId],
  );

  const handleManualSave = useCallback(() => {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    return saveDocument(contentRef.current);
  }, [saveDocument]);

  // ── AI Document Generation (Phil campaign_draft card) ──
  const generateDocument = useCallback(
    async (style = 'overview') => {
      if (!editor || !campaign) return;
      if (!nonprofit?.id) {
        setGenerateProgress('Generation needs an active workspace. Please try again.');
        setTimeout(() => setGenerateProgress(''), 3000);
        return;
      }
      setIsGenerating(true);
      setGenerateProgress('Drafting campaign with Phil…');

      try {
        const { envelope, error } = await intelligenceApi.philV3TextTurn({
          nonprofitId: nonprofit.id,
          campaignId: campaign.id ?? null,
          prompt: buildCampaignDraftPrompt(style, campaign),
        });

        if (error) throw error;

        // Happy path: Phil emitted a native campaign_draft card. Render its
        // content (title + narrative + ask + CTAs) into the editor.
        const card = envelope?.artifacts.cards.find((c) => c.kind === 'campaign_draft');
        const html = card ? campaignDraftCardToHtml(card) : '';

        if (html) {
          editor.commands.setContent(html, { emitUpdate: false });
          contentRef.current = editor.getHTML();
          setTimeout(() => saveDocument(editor.getHTML()), 500);
          setGenerateProgress('Document generated successfully!');
          setTimeout(() => setGenerateProgress(''), 2000);
          return;
        }

        // No card (blocked / abstained / clarify). Surface Phil's message and
        // leave the existing document untouched rather than wiping it.
        const note = envelope?.message.text?.trim();
        setGenerateProgress(note || 'Phil could not draft this campaign yet.');
        setTimeout(() => setGenerateProgress(''), 4000);
      } catch (e) {
        console.error('AI generation error:', e);
        setGenerateProgress('Generation failed. Please try again.');
        setTimeout(() => setGenerateProgress(''), 3000);
      } finally {
        setIsGenerating(false);
      }
    },
    [editor, campaign, nonprofit?.id, saveDocument],
  );

  // ── Image insert ──
  const insertImage = useCallback(() => {
    if (!editor) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (re) => {
        const src = re.target?.result;
        if (typeof src !== 'string') return;
        editor.chain().focus().setImage({ src, alt: file.name }).run();
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }, [editor]);

  const insertImageFromUrl = useCallback(async () => {
    if (!editor) return;
    const url = await promptDialog({
      title: 'Insert image URL',
      placeholder: 'https://…',
      inputType: 'url',
      confirmLabel: 'Insert',
    });
    if (url) {
      editor.chain().focus().setImage({ src: url, alt: 'Campaign image' }).run();
    }
  }, [editor, promptDialog]);

  // ── Insert data block from org tables ──
  const insertDataBlock = useCallback(
    (type, data) => {
      if (!editor) return;
      const html = buildDataBlockHtml(type, data, campaign);

      editor.chain().focus().insertContent(html).run();
    },
    [editor, campaign],
  );

  // ── Metrics ──
  const wordCount = editor?.storage?.characterCount?.words() || 0;
  const charCount = editor?.storage?.characterCount?.characters() || 0;
  const showTableControls = editor?.isActive('table');

  return {
    editor,
    lastSaved,
    isSaving,
    saveError,
    isLoaded,
    isGenerating,
    generateProgress,
    previewDevice,
    setPreviewDevice,
    orgData,
    wordCount,
    charCount,
    showTableControls,
    handleManualSave,
    insertImage,
    insertImageFromUrl,
    insertDataBlock,
    generateDocument,
  };
};
