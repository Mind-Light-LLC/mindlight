import { useState, useRef } from 'react';
import { FONT, REQUIREMENT_TAGS } from './constants';

/**
 * The eligibility tag picker for a volunteer opportunity.
 *
 * All that survives of the four-step create wizard this directory was named
 * for. The wizard itself (its step indicator, its schedule step, and its
 * hand-rolled calendar / time popover) retired with `OpportunityCreateModal`
 * when creation moved to the Blueprint side sheet; this control moved intact
 * into `blueprint/VolunteerOpportunityComposer` because nothing in the kit
 * does comma-joined tags with a custom write-in.
 */
export const SpecialRequirementsTags = ({ value, onChange }) => {
  const [customInput, setCustomInput] = useState('');
  const customRef = useRef(null);

  const activeTags = value
    ? value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const toggleTag = (label) => {
    let next;
    if (activeTags.includes(label)) {
      next = activeTags.filter((t) => t !== label);
    } else {
      next = [...activeTags, label];
    }
    onChange(next.join(', '));
  };

  const addCustom = () => {
    const tag = customInput.trim();
    if (tag && !activeTags.includes(tag)) {
      onChange([...activeTags, tag].join(', '));
    }
    setCustomInput('');
  };

  const handleCustomKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustom();
    }
  };

  const presetLabels = REQUIREMENT_TAGS.map((t) => t.label);
  const customTags = activeTags.filter((t) => !presetLabels.includes(t));

  return (
    <div>
      <label
        style={{
          fontSize: '0.8rem',
          fontWeight: '700',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
          display: 'block',
          marginBottom: '0.5rem',
        }}
      >
        Special Requirements (optional)
      </label>
      <p style={{ fontSize: '0.72rem', color: '#888', margin: '0 0 0.75rem', lineHeight: '1.4' }}>
        Select tags to filter who is eligible for this opportunity. Only volunteers meeting these
        requirements will see it.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.75rem' }}>
        {REQUIREMENT_TAGS.map((tag) => {
          const isActive = activeTags.includes(tag.label);
          return (
            <button
              key={tag.id}
              onClick={() => toggleTag(tag.label)}
              style={{
                padding: '0.35rem 0.75rem',
                borderRadius: '20px',
                border: isActive ? `2px solid ${tag.color}` : '2px solid rgba(0,0,0,0.06)',
                background: isActive ? `${tag.color}12` : 'var(--ml-glass-surface-bg, #fff)',
                cursor: 'pointer',
                fontSize: '0.72rem',
                fontWeight: isActive ? '700' : '600',
                color: isActive ? tag.color : 'var(--ml-color-text-muted, #777)',
                fontFamily: FONT,
                transition: 'all 0.15s ease',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
                whiteSpace: 'nowrap',
              }}
            >
              <span style={{ fontSize: '0.85rem' }}>{tag.emoji}</span>
              {tag.label}
              {isActive && (
                <span
                  style={{
                    marginLeft: '0.2rem',
                    width: '14px',
                    height: '14px',
                    borderRadius: '50%',
                    background: tag.color,
                    color: '#fff',
                    fontSize: '0.55rem',
                    fontWeight: '900',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>

      {customTags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' }}>
          {customTags.map((tag) => (
            <span
              key={tag}
              style={{
                padding: '0.3rem 0.65rem',
                borderRadius: '16px',
                background: 'rgba(124,58,237,0.08)',
                border: '1.5px solid rgba(124,58,237,0.3)',
                fontSize: '0.72rem',
                fontWeight: '700',
                color: 'var(--ml-accent-volunteers, #7c3aed)',
                fontFamily: FONT,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              {tag}
              <button
                onClick={() => toggleTag(tag)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--ml-accent-volunteers, #7c3aed)',
                  fontSize: '0.8rem',
                  fontWeight: '700',
                  padding: 0,
                  lineHeight: 1,
                }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.4rem' }}>
        <input
          ref={customRef}
          type="text"
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={handleCustomKeyDown}
          placeholder="Add custom requirement..."
          style={{
            flex: 1,
            padding: '0.5rem 0.75rem',
            borderRadius: '10px',
            border: '1.5px solid rgba(0,0,0,0.08)',
            fontSize: '0.78rem',
            fontFamily: FONT,
            outline: 'none',
            boxSizing: 'border-box',
          }}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = 'var(--ml-accent-volunteers, #7c3aed)';
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = 'rgba(0,0,0,0.08)';
          }}
        />
        <button
          onClick={addCustom}
          disabled={!customInput.trim()}
          style={{
            padding: '0.5rem 1rem',
            borderRadius: '10px',
            background: customInput.trim()
              ? 'var(--ml-accent-volunteers, #7c3aed)'
              : 'rgba(0,0,0,0.04)',
            border: 'none',
            color: customInput.trim() ? '#fff' : '#ccc',
            fontWeight: '700',
            fontSize: '0.75rem',
            cursor: customInput.trim() ? 'pointer' : 'not-allowed',
            fontFamily: FONT,
            transition: 'all 0.15s ease',
          }}
        >
          + Add
        </button>
      </div>
    </div>
  );
};
