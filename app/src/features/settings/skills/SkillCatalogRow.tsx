/**
 * @module features/settings/skills/SkillCatalogRow
 *
 * One expandable skill row for the Skills settings catalog. Collapsed it shows
 * the label, a short description, and the access / approval badge. Clicking the
 * row (an accessible disclosure button) expands it to reveal the FULL Phil
 * explanation and a "Data it takes in" block listing each declared input.
 *
 * Pure presentation over a `SkillEntry` (`@features/skills`); it never invokes a
 * skill. Themed with the warm-paper `SETTINGS_THEME` tokens, not the dark
 * `@components/ui` primitives.
 */
import React from 'react';
import { ChevronDown } from 'lucide-react';
import type { SkillEntry, SkillInput } from '@features/skills';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { accessBadge, riskLabel } from './skillBadges';

function Badge({ label, title, fg, bg }: { label: string; title: string; fg: string; bg: string }) {
  return (
    <span
      title={title}
      style={{
        fontSize: '0.62rem',
        fontWeight: 700,
        lineHeight: 1.4,
        padding: '0.12rem 0.45rem',
        borderRadius: 999,
        color: fg,
        background: bg,
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </span>
  );
}

function InputRow({ input }: { input: SkillInput }) {
  return (
    <li
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'baseline',
        gap: '0.4rem',
        padding: '0.35rem 0',
        borderTop: `1px solid ${T.borderSubtle}`,
      }}
    >
      <code
        style={{
          fontSize: '0.72rem',
          fontWeight: 700,
          color: T.ink,
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        }}
      >
        {input.name}
      </code>
      <span style={{ fontSize: '0.66rem', fontWeight: 600, color: T.gold }}>{input.type}</span>
      {input.required ? (
        <span style={{ fontSize: '0.6rem', fontWeight: 700, color: T.muted }}>required</span>
      ) : (
        <span style={{ fontSize: '0.6rem', fontWeight: 600, color: T.muted, opacity: 0.8 }}>
          optional
        </span>
      )}
      {input.description ? (
        <span
          style={{
            flexBasis: '100%',
            fontSize: '0.72rem',
            lineHeight: 1.5,
            color: T.muted,
          }}
        >
          {input.description}
        </span>
      ) : null}
    </li>
  );
}

function ExpandedDetail({ skill }: { skill: SkillEntry }) {
  return (
    <div
      style={{
        padding: '0.2rem 1.1rem 0.85rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.7rem',
      }}
    >
      <p style={{ margin: 0, fontSize: '0.78rem', lineHeight: 1.6, color: T.ink }}>
        {skill.details}
      </p>
      <div>
        <div
          style={{
            fontSize: '0.6rem',
            fontWeight: 800,
            letterSpacing: '0.07em',
            textTransform: 'uppercase',
            color: T.muted,
            marginBottom: '0.25rem',
          }}
        >
          Data it takes in
        </div>
        {skill.inputs.length === 0 ? (
          <div style={{ fontSize: '0.74rem', color: T.muted }}>No inputs needed.</div>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {skill.inputs.map((input) => (
              <InputRow key={input.name} input={input} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export type SkillCatalogRowProps = {
  skill: SkillEntry;
};

/** An expandable catalog row: header button (collapsed summary) + detail. */
export function SkillCatalogRow({ skill }: SkillCatalogRowProps) {
  const [open, setOpen] = React.useState(false);
  const [hover, setHover] = React.useState(false);
  const access = accessBadge(skill.access);
  const detailId = `skill-detail-${skill.name}`;

  return (
    <li style={{ borderTop: `1px solid ${T.borderSubtle}` }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls={detailId}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '1rem',
          width: '100%',
          padding: '0.7rem 1.1rem',
          border: 'none',
          background: hover ? T.surface : 'transparent',
          font: 'inherit',
          textAlign: 'left',
          cursor: 'pointer',
          transition: 'background 120ms ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem', minWidth: 0 }}>
          <ChevronDown
            size={15}
            aria-hidden
            style={{
              flexShrink: 0,
              marginTop: '0.15rem',
              color: T.muted,
              transform: open ? 'rotate(0deg)' : 'rotate(-90deg)',
              transition: 'transform 140ms ease',
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: T.ink }}>{skill.label}</div>
            <p
              style={{
                margin: '0.15rem 0 0',
                fontSize: '0.76rem',
                lineHeight: 1.5,
                color: T.muted,
              }}
            >
              {skill.description}
            </p>
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: '0.3rem',
            flexShrink: 0,
          }}
        >
          <Badge label={access.label} title={access.title} fg={access.fg} bg={access.bg} />
          <span style={{ fontSize: '0.6rem', fontWeight: 600, color: T.muted }}>
            {riskLabel(skill.risk)}
          </span>
        </div>
      </button>
      <div id={detailId} hidden={!open}>
        {open ? <ExpandedDetail skill={skill} /> : null}
      </div>
    </li>
  );
}
