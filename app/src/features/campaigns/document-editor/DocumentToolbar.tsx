/**
 * DocumentToolbar — Full Google-Docs-style toolbar for the Campaign Document Editor.
 *
 * Features:
 * - Text formatting (bold, italic, underline, strikethrough)
 * - Headings (H1, H2, H3, paragraph)
 * - Text alignment (left, center, right, justify)
 * - Lists (ordered, unordered)
 * - Full color picker for text color (hex + palette)
 * - Full highlight color picker
 * - Blockquote, horizontal rule
 * - Links, Images, Tables
 * - Undo/Redo
 */
import { useCallback } from 'react';
import type { Editor } from '@tiptap/react';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Quote,
  Minus,
  Link2,
  Unlink,
  Image as ImageIcon,
  Table as TableIcon,
  Undo2,
  Redo2,
  Type,
  Highlighter,
} from 'lucide-react';
import { TEXT_COLORS, HIGHLIGHT_COLORS } from './document-toolbar/constants';
import { ColorPicker } from './document-toolbar/ColorPicker';
import { HeadingSelect } from './document-toolbar/HeadingSelect';
import { Sep, TBtn } from './document-toolbar/ToolbarButton';
import { usePromptDialog } from '@components/ui/PromptDialog';

/* ═══════════════════════════════════════════════════
   DOCUMENT TOOLBAR
   ═══════════════════════════════════════════════════ */
interface DocumentToolbarProps {
  editor: Editor | null;
  onInsertImage: () => void;
  onInsertImageUrl?: () => void;
}

const DocumentToolbar = ({
  editor,
  onInsertImage,
  onInsertImageUrl: _onInsertImageUrl,
}: DocumentToolbarProps) => {
  const promptDialog = usePromptDialog();

  const handleLink = useCallback(async () => {
    if (!editor) return;
    if (editor.isActive('link')) {
      editor.chain().focus().unsetLink().run();
    } else {
      const url = await promptDialog({
        title: 'Insert link',
        placeholder: 'https://…',
        inputType: 'url',
        confirmLabel: 'Insert',
      });
      if (url) {
        editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
      }
    }
  }, [editor, promptDialog]);

  const handleTable = useCallback(() => {
    if (!editor) return;
    editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  }, [editor]);

  if (!editor) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.15rem',
        padding: '0.4rem 0.75rem',
        flexWrap: 'wrap',
      }}
    >
      {/* Undo / Redo */}
      <TBtn icon={Undo2} onClick={() => editor.chain().focus().undo().run()} title="Undo" />
      <TBtn icon={Redo2} onClick={() => editor.chain().focus().redo().run()} title="Redo" />

      <Sep />

      {/* Heading select */}
      <HeadingSelect editor={editor} />

      <Sep />

      {/* Formatting */}
      <TBtn
        icon={Bold}
        isActive={editor.isActive('bold')}
        onClick={() => editor.chain().focus().toggleBold().run()}
        title="Bold"
      />
      <TBtn
        icon={Italic}
        isActive={editor.isActive('italic')}
        onClick={() => editor.chain().focus().toggleItalic().run()}
        title="Italic"
      />
      <TBtn
        icon={UnderlineIcon}
        isActive={editor.isActive('underline')}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        title="Underline"
      />
      <TBtn
        icon={Strikethrough}
        isActive={editor.isActive('strike')}
        onClick={() => editor.chain().focus().toggleStrike().run()}
        title="Strikethrough"
      />

      <Sep />

      {/* Text Color */}
      <ColorPicker
        colors={TEXT_COLORS}
        activeColor={editor.getAttributes('textStyle')?.color || '#000000'}
        onSelect={(color) => {
          if (color) editor.chain().focus().setColor(color).run();
          else editor.chain().focus().unsetColor().run();
        }}
        label="Text Color"
        Icon={Type}
      />

      {/* Highlight */}
      <ColorPicker
        colors={HIGHLIGHT_COLORS}
        activeColor={editor.getAttributes('highlight')?.color || 'transparent'}
        onSelect={(color) => {
          if (color) editor.chain().focus().toggleHighlight({ color }).run();
          else editor.chain().focus().unsetHighlight().run();
        }}
        label="Highlight"
        Icon={Highlighter}
      />

      <Sep />

      {/* Alignment */}
      <TBtn
        icon={AlignLeft}
        isActive={editor.isActive({ textAlign: 'left' })}
        onClick={() => editor.chain().focus().setTextAlign('left').run()}
        title="Align Left"
      />
      <TBtn
        icon={AlignCenter}
        isActive={editor.isActive({ textAlign: 'center' })}
        onClick={() => editor.chain().focus().setTextAlign('center').run()}
        title="Center"
      />
      <TBtn
        icon={AlignRight}
        isActive={editor.isActive({ textAlign: 'right' })}
        onClick={() => editor.chain().focus().setTextAlign('right').run()}
        title="Align Right"
      />
      <TBtn
        icon={AlignJustify}
        isActive={editor.isActive({ textAlign: 'justify' })}
        onClick={() => editor.chain().focus().setTextAlign('justify').run()}
        title="Justify"
      />

      <Sep />

      {/* Lists */}
      <TBtn
        icon={List}
        isActive={editor.isActive('bulletList')}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        title="Bullet List"
      />
      <TBtn
        icon={ListOrdered}
        isActive={editor.isActive('orderedList')}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        title="Ordered List"
      />

      <Sep />

      {/* Block elements */}
      <TBtn
        icon={Quote}
        isActive={editor.isActive('blockquote')}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        title="Quote"
      />
      <TBtn
        icon={Minus}
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
        title="Divider"
      />

      <Sep />

      {/* Link */}
      <TBtn
        icon={editor.isActive('link') ? Unlink : Link2}
        isActive={editor.isActive('link')}
        onClick={handleLink}
        title="Link"
      />

      {/* Image */}
      <button
        onMouseDown={(e) => {
          e.preventDefault();
          onInsertImage();
        }}
        title="Upload Image"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.2rem',
          padding: '0.25rem 0.5rem',
          borderRadius: '6px',
          border: '1px solid rgba(37, 99, 235,0.2)',
          background: 'rgba(37, 99, 235,0.06)',
          cursor: 'pointer',
          fontSize: '0.68rem',
          fontWeight: '600',
          color: '#B8860B',
        }}
      >
        <ImageIcon size={13} /> Image
      </button>

      {/* Table */}
      <TBtn icon={TableIcon} onClick={handleTable} title="Insert Table" />
    </div>
  );
};

export default DocumentToolbar;
