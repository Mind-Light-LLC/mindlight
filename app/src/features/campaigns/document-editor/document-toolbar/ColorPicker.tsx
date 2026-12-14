import { useState, useRef, useEffect } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

/* ─── Popover for color pickers ─── */
interface ColorPickerProps {
  colors: string[];
  activeColor?: string | null;
  onSelect: (color: string | null) => void;
  _onCustom?: (color: string) => void;
  label: string;
  Icon: LucideIcon;
}

export const ColorPicker = ({
  colors,
  activeColor,
  onSelect,
  _onCustom,
  label,
  Icon,
}: ColorPickerProps) => {
  const [open, setOpen] = useState(false);
  const [customHex, setCustomHex] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      {/* Button */}
      <button
        onMouseDown={(e) => {
          e.preventDefault();
          setOpen(!open);
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.15rem',
          padding: '0.3rem 0.4rem',
          borderRadius: '6px',
          border: '1px solid transparent',
          background: open ? 'rgba(0,0,0,0.06)' : 'transparent',
          cursor: 'pointer',
          transition: 'background 0.15s',
        }}
        title={label}
      >
        <Icon size={15} color="#555" />
        <div
          style={{
            width: '14px',
            height: '3px',
            borderRadius: '1px',
            ...accentGlass('#2563EB'),
            marginTop: '1px',
          }}
        />
        <ChevronDown size={10} color="#999" />
      </button>

      {/* Popover */}
      {open && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            marginTop: '4px',
            ...neutralGlass(),
            borderRadius: '12px',
            border: '1px solid rgba(0,0,0,0.1)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
            padding: '0.75rem',
            zIndex: 1000,
            width: '260px',
          }}
        >
          <div
            style={{
              fontSize: '0.7rem',
              fontWeight: '700',
              color: '#888',
              marginBottom: '0.5rem',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            {label}
          </div>

          {/* Preset grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(8, 1fr)',
              gap: '4px',
              marginBottom: '0.6rem',
            }}
          >
            {colors.map((color) => (
              <button
                key={color}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(color === 'transparent' ? null : color);
                  setOpen(false);
                }}
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '6px',
                  border: activeColor === color ? '2px solid #2563EB' : '1px solid rgba(0,0,0,0.1)',
                  background:
                    color === 'transparent'
                      ? 'repeating-conic-gradient(var(--ml-color-border-subtle, #ddd) 0% 25%, transparent 0% 50%) 50% / 10px 10px'
                      : color,
                  cursor: 'pointer',
                  boxShadow: activeColor === color ? '0 0 0 2px rgba(37, 99, 235,0.3)' : 'none',
                  transition: 'all 0.15s',
                }}
                title={color}
              />
            ))}
          </div>

          {/* Custom hex input + native color */}
          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
            <input
              type="color"
              value={activeColor || '#000000'}
              onChange={(e) => {
                onSelect(e.target.value);
                setOpen(false);
              }}
              style={{
                width: '32px',
                height: '32px',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                padding: 0,
                background: 'none',
              }}
              title="Pick any color"
            />
            <div style={{ position: 'relative', flex: 1 }}>
              <span
                style={{
                  position: 'absolute',
                  left: '0.5rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  fontSize: '0.72rem',
                  fontWeight: '700',
                  color: '#999',
                }}
              >
                #
              </span>
              <input
                type="text"
                placeholder="HEX"
                value={customHex}
                onChange={(e) =>
                  setCustomHex(e.target.value.replace(/[^a-fA-F0-9]/g, '').slice(0, 6))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && customHex.length >= 3) {
                    onSelect(`#${customHex}`);
                    setCustomHex('');
                    setOpen(false);
                  }
                }}
                style={{
                  width: '100%',
                  padding: '0.35rem 0.5rem 0.35rem 1.2rem',
                  border: '1px solid rgba(0,0,0,0.1)',
                  borderRadius: '6px',
                  fontSize: '0.75rem',
                  fontFamily: '"JetBrains Mono", "Fira Code", "SF Mono", Consolas, monospace',
                }}
              />
            </div>
            <button
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(null);
                setOpen(false);
              }}
              style={{
                padding: '0.35rem 0.6rem',
                borderRadius: '6px',
                border: '1px solid rgba(0,0,0,0.1)',
                ...neutralGlass(),
                fontSize: '0.68rem',
                fontWeight: '600',
                color: '#888',
                cursor: 'pointer',
              }}
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
