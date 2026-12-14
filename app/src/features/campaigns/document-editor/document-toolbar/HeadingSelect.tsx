import { useState, useRef, useEffect } from 'react';
import type { Editor } from '@tiptap/react';
import { ChevronDown } from 'lucide-react';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

/* ─── Heading dropdown ─── */
interface HeadingSelectProps {
  editor: Editor;
}

export const HeadingSelect = ({ editor }: HeadingSelectProps) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  const current = editor?.isActive('heading', { level: 1 })
    ? 'H1'
    : editor?.isActive('heading', { level: 2 })
      ? 'H2'
      : editor?.isActive('heading', { level: 3 })
        ? 'H3'
        : 'P';

  const options = [
    { label: 'Paragraph', value: 'P', action: () => editor.chain().focus().setParagraph().run() },
    {
      label: 'Heading 1',
      value: 'H1',
      action: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
      style: { fontSize: '1.1rem', fontWeight: '800' },
    },
    {
      label: 'Heading 2',
      value: 'H2',
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      style: { fontSize: '0.95rem', fontWeight: '700' },
    },
    {
      label: 'Heading 3',
      value: 'H3',
      action: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
      style: { fontSize: '0.85rem', fontWeight: '700' },
    },
  ];

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        onMouseDown={(e) => {
          e.preventDefault();
          setOpen(!open);
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.25rem',
          padding: '0.3rem 0.5rem',
          borderRadius: '6px',
          border: '1px solid rgba(0,0,0,0.08)',
          ...(open ? accentGlass('#2563EB') : neutralGlass()),
          cursor: 'pointer',
          fontSize: '0.72rem',
          fontWeight: '700',
          color: 'var(--ml-color-text-muted, #555)',
          minWidth: '70px',
          justifyContent: 'space-between',
        }}
      >
        {current} <ChevronDown size={10} />
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            marginTop: '4px',
            ...neutralGlass(),
            border: '1px solid rgba(0,0,0,0.08)',
            borderRadius: '10px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.1)',
            padding: '0.3rem',
            zIndex: 1000,
            minWidth: '140px',
          }}
        >
          {options.map((opt) => (
            <button
              key={opt.value}
              onMouseDown={(e) => {
                e.preventDefault();
                opt.action();
                setOpen(false);
              }}
              style={{
                width: '100%',
                padding: '0.45rem 0.75rem',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                textAlign: 'left',
                background: current === opt.value ? 'rgba(37, 99, 235,0.1)' : 'transparent',
                color: '#333',
                ...(opt.style || { fontSize: '0.8rem' }),
                transition: 'background 0.15s',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
