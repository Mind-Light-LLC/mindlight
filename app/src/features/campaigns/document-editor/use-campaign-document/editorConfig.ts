import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import TextAlign from '@tiptap/extension-text-align';
import Underline from '@tiptap/extension-underline';
import { Color } from '@tiptap/extension-color';
import { TextStyle } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import Link from '@tiptap/extension-link';

/** TipTap extensions for the campaign document editor. */
export const createCampaignEditorExtensions = () => [
  StarterKit,
  Underline,
  TextStyle,
  Color,
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Image.configure({
    inline: false,
    allowBase64: true,
    HTMLAttributes: { class: 'campaign-doc-image' },
  }),
  Link.configure({ openOnClick: false }),
  Table.configure({ resizable: true }),
  TableRow,
  TableHeader,
  TableCell,
  CharacterCount,
  Placeholder.configure({
    placeholder: ({ node }) => {
      if (node.type.name === 'heading') return 'Add a heading…';
      return 'Start writing, or click "AI Generate" to create your document automatically…';
    },
  }),
];

/** Editor props handling image drag-drop and paste. */
export const campaignEditorProps = {
  handleDrop: (view, event, _slice, moved) => {
    if (!moved && event.dataTransfer?.files?.length) {
      const file = event.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        event.preventDefault();
        const reader = new FileReader();
        reader.onload = (e) => {
          const { schema } = view.state;
          const node = schema.nodes.image.create({ src: e.target.result, alt: file.name });
          const pos = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (pos) {
            const tr = view.state.tr.insert(pos.pos, node);
            view.dispatch(tr);
          }
        };
        reader.readAsDataURL(file);
        return true;
      }
    }
    return false;
  },
  handlePaste: (view, event) => {
    const items = event.clipboardData?.items;
    if (!items) return false;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        event.preventDefault();
        const file = item.getAsFile();
        const reader = new FileReader();
        reader.onload = (e) => {
          view.dispatch(
            view.state.tr.replaceSelectionWith(
              view.state.schema.nodes.image.create({
                src: e.target.result,
                alt: 'pasted-image',
              }),
            ),
          );
        };
        reader.readAsDataURL(file);
        return true;
      }
    }
    return false;
  },
};
