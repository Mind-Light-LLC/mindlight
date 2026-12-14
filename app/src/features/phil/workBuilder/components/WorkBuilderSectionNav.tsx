import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import type { PhilWorkBuilderSection } from '../types';
import { getSectionMissingCount } from '../utils/workBuilderFields';

type WorkBuilderSectionNavProps = {
  sections: PhilWorkBuilderSection[];
  activeSectionId: string;
  missingRequiredFieldIds: string[];
  onSelect: (sectionId: string) => void;
};

export function WorkBuilderSectionNav({
  sections,
  activeSectionId,
  missingRequiredFieldIds,
  onSelect,
}: WorkBuilderSectionNavProps) {
  return (
    <nav style={{ display: 'grid', gap: '0.45rem' }} aria-label="Builder sections">
      {sections.map((section) => {
        const active = section.id === activeSectionId;
        const missing = getSectionMissingCount(section.fields, missingRequiredFieldIds);
        return (
          <button
            key={section.id}
            type="button"
            onClick={() => onSelect(section.id)}
            style={{
              textAlign: 'left',
              padding: '0.65rem 0.75rem',
              borderRadius: 12,
              border: active
                ? '1px solid var(--ml-color-border-subtle, #8B6C2F)'
                : '1px solid rgba(15,23,42,0.08)',
              background: String(neutralGlass().background),
              cursor: 'pointer',
              color: active
                ? 'var(--ml-color-text-primary, #3f2f13)'
                : 'var(--ml-color-text-primary, #475569)',
              fontSize: '0.76rem',
              fontWeight: 800,
            }}
          >
            <span>{section.title}</span>
            {missing > 0 ? (
              <span
                style={{
                  float: 'right',
                  color: 'var(--ml-color-danger-ink, #b45309)',
                }}
              >
                {missing}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}
