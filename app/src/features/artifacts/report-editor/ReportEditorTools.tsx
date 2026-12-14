import { useState } from 'react';
import { useEditorState } from '@tiptap/react';
import type { Editor } from '@tiptap/core';
import { GlassButton as Button } from '@components/ui/glass';
import Input from '@components/ui/Input';

export function ReportEditorTools({
  editor,
  disabled,
}: {
  editor: Editor | null;
  disabled: boolean;
}) {
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState('');
  useEditorState({ editor, selector: (state) => state.editor?.state });
  const chain = () => editor?.chain().focus();
  const actions = [
    ['Bold', () => chain()?.toggleBold().run(), editor?.isActive('bold')],
    ['Italic', () => chain()?.toggleItalic().run(), editor?.isActive('italic')],
    ['Underline', () => chain()?.toggleUnderline().run(), editor?.isActive('underline')],
    ['Strike', () => chain()?.toggleStrike().run(), editor?.isActive('strike')],
    ['Bullet list', () => chain()?.toggleBulletList().run(), editor?.isActive('bulletList')],
    ['Numbered list', () => chain()?.toggleOrderedList().run(), editor?.isActive('orderedList')],
    ...([1, 2, 3] as const).map(
      (level) =>
        [
          `Heading ${level}`,
          () => chain()?.toggleHeading({ level }).run(),
          editor?.isActive('heading', { level }),
        ] as const,
    ),
    ['Paragraph', () => chain()?.setParagraph().run(), editor?.isActive('paragraph')],
    [
      'Insert table',
      () => chain()?.insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run(),
      undefined,
      editor?.isActive('table'),
    ],
    ['Add table row', () => chain()?.addRowAfter().run(), undefined, !editor?.isActive('table')],
    ['Remove table row', () => chain()?.deleteRow().run(), undefined, !editor?.isActive('table')],
  ] as const;
  return (
    <details className="report-tools">
      <summary>Formatting</summary>
      <div className="report-controls" role="group" aria-label="Narrative formatting">
        {actions.map(([label, run, active, blocked]) => (
          <Button
            key={label}
            tone="clear"
            disabled={disabled || !editor || blocked}
            aria-pressed={active}
            onMouseDown={(event) => event.preventDefault()}
            onClick={run}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="report-controls">
        <Input
          label="Link address"
          value={link}
          disabled={disabled}
          error={linkError}
          onChange={(event) => {
            setLink(event.target.value);
            setLinkError('');
          }}
        />
        <Button
          tone="clear"
          disabled={disabled}
          onClick={() => {
            if (!/^(https?:\/\/|mailto:)[^\s]+$/i.test(link) || editor?.state.selection.empty) {
              setLinkError('Select report text and enter an http, https or email address.');
              return;
            }
            chain()?.setLink({ href: link }).run();
            setLink('');
          }}
        >
          Apply link
        </Button>
        <Button
          tone="clear"
          disabled={disabled || !editor?.isActive('link')}
          onClick={() => chain()?.unsetLink().run()}
        >
          Remove link
        </Button>
      </div>
    </details>
  );
}
