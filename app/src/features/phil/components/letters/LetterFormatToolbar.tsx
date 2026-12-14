import React from 'react';
import type { Editor } from '@tiptap/react';
import {
  Bold as BoldIcon,
  Heading as HeadingIcon,
  Italic as ItalicIcon,
  List as ListIcon,
  ListOrdered as ListOrderedIcon,
} from 'lucide-react';
import { LetterFillInChips } from './LetterFillInChips';
import { HAIRLINE, ToolButton, toolbarStyle } from './philLetterEditorChrome';

export function LetterFormatToolbar({
  editor,
  onInsert,
}: {
  editor: Editor;
  onInsert: (token: string) => void;
}) {
  return (
    <div style={toolbarStyle}>
      <ToolButton
        label="Bold"
        active={editor.isActive('bold')}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <BoldIcon size={15} />
      </ToolButton>
      <ToolButton
        label="Italic"
        active={editor.isActive('italic')}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <ItalicIcon size={15} />
      </ToolButton>
      <ToolButton
        label="Heading"
        active={editor.isActive('heading', { level: 2 })}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <HeadingIcon size={15} />
      </ToolButton>
      <ToolButton
        label="Bulleted list"
        active={editor.isActive('bulletList')}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <ListIcon size={15} />
      </ToolButton>
      <ToolButton
        label="Numbered list"
        active={editor.isActive('orderedList')}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrderedIcon size={15} />
      </ToolButton>
      <span
        aria-hidden="true"
        style={{ width: 1, alignSelf: 'stretch', background: HAIRLINE, margin: '0 0.4rem' }}
      />
      <LetterFillInChips onInsert={onInsert} />
    </div>
  );
}
