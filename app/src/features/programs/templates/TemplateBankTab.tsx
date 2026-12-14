import React, { useState } from 'react';
import { colors, typography } from '@styles/tokens';
import { PROGRAM_TEMPLATES } from './catalog';
import { TemplateSurfacePreview } from './TemplateSurfacePreview';
import { TemplateDetailPanel } from './TemplateDetailPanel';
import { TEMPLATE_USE_CASE_LABELS, type ProgramTemplate, type TemplateUseCase } from './types';

const ACCENT = colors.successDark;

export type TemplateBankTabProps = {
  /** Clone: opens the program blueprint sheet pre-filled from the template. */
  onUseTemplate: (template: ProgramTemplate) => void;
  /** Start from an empty program / describe it to Phil instead of a template. */
  onStartBlank: () => void;
  /** Plan program limit reached: browsing stays open, creating is blocked. */
  atLimit?: boolean;
};

const BOARD_TEMPLATE_SUMMARIES: Record<string, string> = {
  'after-school':
    'Intake form, attendance, 3 outcomes, a weekly budget line. Used for the youth program.',
  'food-pantry': 'Household intake, pounds distributed, partner list.',
  'community-arts': 'Sessions, registrations, a feedback question.',
  'youth-jobs': 'Application, award, disbursement from a restricted fund.',
};

const SETUP_ITEMS = [
  { label: 'Intake', detail: '8 questions. Guardians can fill it by text with Phil.' },
  { label: 'Record', detail: 'Attendance per session, 3 outcomes with a denominator each.' },
  { label: 'Finances', detail: 'One budget line per month, a fund if the program is restricted.' },
] as const;

const panelStyle: React.CSSProperties = {
  borderRadius: '22px',
  padding: '20px 24px 22px',
  background: 'var(--ml-color-surface-card)',
  border: '1px solid rgba(146, 112, 44, 0.18)',
  boxShadow: '0 14px 40px rgba(97, 74, 32, 0.08)',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
};

const sectionKickerStyle: React.CSSProperties = {
  fontSize: '11px',
  fontWeight: 700,
  letterSpacing: '0.12em',
  color: 'var(--ml-color-text-muted)',
};

const mutedSmallStyle: React.CSSProperties = {
  fontSize: '12px',
  color: 'var(--ml-color-text-muted)',
};

const itemRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  padding: '10px 12px',
  borderRadius: '12px',
  background: 'rgba(146, 112, 44, 0.05)',
};

function filterChipStyle(active: boolean): React.CSSProperties {
  return {
    padding: '0.35rem 0.75rem',
    borderRadius: 999,
    border: `1px solid ${active ? ACCENT : 'rgba(146, 112, 44, 0.22)'}`,
    background: active ? ACCENT : 'transparent',
    color: active ? '#fff' : colors.textSecondary,
    fontWeight: 700,
    fontSize: '0.75rem',
    cursor: 'pointer',
  };
}

/**
 * TemplateBankTab (Board 41): five shapes with what each sets up, a describe-it-to-Phil
 * option ("Your own"), and a live "What the template sets up" preview panel beside the list.
 */
export function TemplateBankTab({
  onUseTemplate,
  onStartBlank,
  atLimit = false,
}: TemplateBankTabProps) {
  const [useCase, setUseCase] = useState<TemplateUseCase | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string>('after-school');
  const [previewing, setPreviewing] = useState<ProgramTemplate | null>(null);

  const present = Array.from(new Set(PROGRAM_TEMPLATES.map((t) => t.useCase)));
  const visible =
    useCase === 'all' ? PROGRAM_TEMPLATES : PROGRAM_TEMPLATES.filter((t) => t.useCase === useCase);
  const activeTemplate =
    visible.find((t) => t.id === selectedId) ?? visible[0] ?? PROGRAM_TEMPLATES[0];

  return (
    <div
      style={{
        fontFamily: typography.family,
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
      }}
    >
      {atLimit ? (
        <div
          role="status"
          style={{
            padding: '0.7rem 0.95rem',
            borderRadius: 12,
            background: 'rgba(234,179,8,0.12)',
            fontSize: '0.82rem',
            color: colors.textSecondary,
          }}
        >
          You have reached your plan&apos;s program limit. Browse freely; upgrade to start another
          program.
        </div>
      ) : null}

      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setUseCase('all')}
          style={filterChipStyle(useCase === 'all')}
        >
          All {PROGRAM_TEMPLATES.length}
        </button>
        {present.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setUseCase(key)}
            style={filterChipStyle(useCase === key)}
          >
            {TEMPLATE_USE_CASE_LABELS[key]}
          </button>
        ))}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '18px',
          minHeight: 0,
        }}
      >
        <section aria-label="Templates" style={panelStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={sectionKickerStyle}>TEMPLATES · 5</div>
            <div style={mutedSmallStyle}>start a program from a shape, not a blank page</div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {visible.map((template) => {
              const isSelected = activeTemplate?.id === template.id;
              const summary = BOARD_TEMPLATE_SUMMARIES[template.id] ?? template.tagline;
              return (
                <div
                  key={template.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(template.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(template.id);
                    }
                  }}
                  style={{
                    ...itemRowStyle,
                    background: isSelected ? 'rgba(5, 150, 105, 0.08)' : 'rgba(146, 112, 44, 0.05)',
                    border: isSelected
                      ? '1px solid rgba(5, 150, 105, 0.24)'
                      : '1px solid transparent',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        color: 'var(--ml-color-text-primary, #1c1913)',
                      }}
                    >
                      {template.title}
                    </div>
                    <div style={mutedSmallStyle}>{summary}</div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPreviewing(template);
                    }}
                    style={{
                      height: '36px',
                      padding: '0 12px',
                      borderRadius: '9999px',
                      border: '1px solid rgba(146, 112, 44, 0.24)',
                      background: 'transparent',
                      color: 'var(--ml-color-text-muted, #5f5745)',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    aria-label="Use template"
                    disabled={atLimit}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUseTemplate(template);
                    }}
                    style={{
                      height: '36px',
                      padding: '0 16px',
                      borderRadius: '9999px',
                      border: '1px solid rgba(146, 112, 44, 0.34)',
                      background: 'transparent',
                      color: 'var(--ml-color-text-primary, #1c1913)',
                      fontSize: '13px',
                      fontWeight: 600,
                      cursor: atLimit ? 'not-allowed' : 'pointer',
                      opacity: atLimit ? 0.5 : 1,
                    }}
                  >
                    Start from this
                  </button>
                  <div style={{ display: 'none' }}>
                    <TemplateSurfacePreview template={template} compact />
                  </div>
                </div>
              );
            })}

            <div style={itemRowStyle}>
              <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    color: 'var(--ml-color-text-primary, #1c1913)',
                  }}
                >
                  Your own
                </div>
                <div style={mutedSmallStyle}>
                  Describe the program to Phil. He proposes the shape; you edit it before anything
                  is created.
                </div>
              </div>
              <button
                type="button"
                disabled={atLimit}
                onClick={onStartBlank}
                style={{
                  height: '36px',
                  padding: '0 16px',
                  borderRadius: '9999px',
                  border: 0,
                  background: ACCENT,
                  color: '#fff',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: atLimit ? 'not-allowed' : 'pointer',
                  opacity: atLimit ? 0.5 : 1,
                }}
              >
                Describe it
              </button>
            </div>
          </div>
        </section>

        <section aria-label="Preview" style={panelStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={sectionKickerStyle}>WHAT THE TEMPLATE SETS UP</div>
            <div style={mutedSmallStyle}>editable before you confirm</div>
          </div>

          <div
            style={{
              fontSize: '20px',
              fontFamily: typography.serif,
              fontWeight: 500,
              color: 'var(--ml-color-text-primary)',
            }}
          >
            {activeTemplate?.title ?? 'After-School Program'}
          </div>

          {SETUP_ITEMS.map((item) => (
            <div key={item.label} style={itemRowStyle}>
              <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                <div style={{ fontSize: '14px', fontWeight: 600 }}>{item.label}</div>
                <div style={mutedSmallStyle}>{item.detail}</div>
              </div>
            </div>
          ))}

          <div style={{ ...itemRowStyle, gap: '14px', padding: '14px 16px', borderRadius: '14px' }}>
            <span
              aria-hidden="true"
              style={{
                width: '34px',
                height: '34px',
                flex: '0 0 34px',
                borderRadius: '9999px',
                background: ACCENT,
              }}
            />
            <div style={{ flex: '1 1 auto', minWidth: 0 }}>
              <div style={{ fontSize: '14px', fontWeight: 600 }}>
                Phil will prefill from the youth program
              </div>
              <div style={mutedSmallStyle}>
                Same intake questions, new outcomes. Confirm or change each.
              </div>
            </div>
          </div>
        </section>
      </div>

      {previewing ? (
        <TemplateDetailPanel
          template={previewing}
          onClose={() => setPreviewing(null)}
          onUse={(t) => {
            setPreviewing(null);
            onUseTemplate(t);
          }}
        />
      ) : null}
    </div>
  );
}
