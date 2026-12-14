/**
 * @module features/settings/skills/SkillRegistryRow
 *
 * One expandable row for a Phil SKILL, as opposed to a read tool.
 *
 * Collapsed: the label, what the skill emits, and whether it can act without
 * asking. Expanded: what it takes in, what it writes, and WHEN IT STANDS DOWN.
 *
 * The abstain list is the reason this row is worth a customer's time. Every
 * other catalog in the product lists what software might do; this one carries
 * the skill's own written record of what it refuses to do without evidence, in
 * the words the engine actually enforces.
 */
import React from 'react';
import { ChevronDown } from 'lucide-react';
import type { PhilManifestSkill } from '@features/phil';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';

/**
 * Approval class as a person reads it. `read_only` is the safe majority and
 * gets the quiet treatment; anything that can change a row is called out,
 * because that is the distinction a director actually cares about.
 */
function approvalBadge(approvalClass: string): {
  label: string;
  title: string;
  fg: string;
  bg: string;
} {
  if (approvalClass === 'read_only') {
    return {
      label: 'Reads only',
      title: 'This skill never changes your data.',
      fg: '#3f6212',
      bg: 'rgba(101, 163, 13, 0.14)',
    };
  }
  return {
    label: 'Needs your approval',
    title: 'This skill stages a change for you to approve. It never writes on its own.',
    fg: '#92400e',
    bg: 'rgba(217, 119, 6, 0.14)',
  };
}

function Detail({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginTop: '0.7rem' }}>
      <div
        style={{
          fontSize: '0.6rem',
          fontWeight: 800,
          letterSpacing: '0.09em',
          textTransform: 'uppercase',
          color: T.muted,
          marginBottom: '0.25rem',
        }}
      >
        {title}
      </div>
      {children}
    </div>
  );
}

export function SkillRegistryRow({ skill }: { skill: PhilManifestSkill }) {
  const [open, setOpen] = React.useState(false);
  const badge = approvalBadge(skill.approvalClass);
  const bodyId = `skill-registry-${skill.name}`;

  return (
    <li style={{ borderTop: `1px solid ${T.borderSubtle}` }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={bodyId}
        data-testid={`skill-registry-row-${skill.name}`}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.6rem',
          padding: '0.7rem 1.1rem',
          background: 'none',
          border: 'none',
          textAlign: 'left',
          cursor: 'pointer',
          font: 'inherit',
        }}
      >
        <span style={{ flex: 1, minWidth: 0 }}>
          <span
            style={{
              display: 'block',
              fontSize: '0.84rem',
              fontWeight: 700,
              color: T.ink,
            }}
          >
            {skill.label}
          </span>
          <span
            style={{
              display: 'block',
              marginTop: '0.12rem',
              fontSize: '0.76rem',
              lineHeight: 1.5,
              color: T.muted,
            }}
          >
            {skill.outputs}
          </span>
        </span>
        <span
          title={badge.title}
          style={{
            fontSize: '0.62rem',
            fontWeight: 700,
            lineHeight: 1.4,
            padding: '0.12rem 0.45rem',
            borderRadius: 999,
            color: badge.fg,
            background: badge.bg,
            whiteSpace: 'nowrap',
            flex: 'none',
          }}
        >
          {badge.label}
        </span>
        <ChevronDown
          size={15}
          aria-hidden
          style={{
            flex: 'none',
            color: T.muted,
            transform: open ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.15s ease',
          }}
        />
      </button>

      {open ? (
        <div id={bodyId} style={{ padding: '0 1.1rem 0.95rem', fontSize: '0.78rem', color: T.ink }}>
          {skill.doc ? (
            <Detail title="What it is for">
              {/* The manifest body: prose whoever built the skill wrote about why
                  it exists. Rendered as plain paragraphs rather than parsed
                  markdown, because a settings row is not a document viewer and
                  the first paragraphs are what a person actually reads. */}
              {skill.doc
                .split(/\n\s*\n/)
                .slice(0, 3)
                .map((para) => (
                  <p
                    key={para.slice(0, 40)}
                    style={{ margin: '0 0 0.5rem', lineHeight: 1.55, color: T.muted }}
                  >
                    {para.replace(/\n/g, ' ')}
                  </p>
                ))}
            </Detail>
          ) : null}

          <Detail title="What starts it">
            <p style={{ margin: 0, lineHeight: 1.55, color: T.muted }}>{skill.inputs}</p>
          </Detail>

          {skill.sources.length > 0 ? (
            <Detail title="What it reads">
              <ul
                style={{
                  listStyle: 'none',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.3rem',
                  margin: 0,
                  padding: 0,
                }}
              >
                {skill.sources.map((source) => (
                  <li
                    key={`${source.table}-${source.access}`}
                    title={`${source.access} access`}
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 600,
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      color: T.muted,
                      border: `1px solid ${T.borderSubtle}`,
                      borderRadius: 999,
                      padding: '0.1rem 0.45rem',
                    }}
                  >
                    {source.table}
                  </li>
                ))}
              </ul>
            </Detail>
          ) : null}

          {skill.sideEffects.length > 0 ? (
            <Detail title="What it changes">
              <ul style={{ margin: 0, paddingLeft: '1.05rem', lineHeight: 1.55, color: T.muted }}>
                {skill.sideEffects.map((effect) => (
                  <li key={effect}>{effect}</li>
                ))}
              </ul>
            </Detail>
          ) : null}

          {skill.abstainWhen.length > 0 ? (
            <Detail title="When Phil stands down">
              <ul style={{ margin: 0, paddingLeft: '1.05rem', lineHeight: 1.55, color: T.muted }}>
                {skill.abstainWhen.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </Detail>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
