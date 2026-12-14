import React from 'react';
import { Check, Circle } from 'lucide-react';
import { PhilCardShell } from './PhilCardShell';

export type SetupToolAccess = 'connected' | 'shared_via_org' | 'needs_connect';

export interface SetupToolItem {
  slug: string;
  name: string;
  /** Vendor family used to honor exclusions such as `no_microsoft`. */
  family?: string;
  access: SetupToolAccess;
}

export interface PhilWorkspaceSetupCardProps {
  orgProfileReady: boolean;
  programsReady: boolean;
  tools: readonly SetupToolItem[];
  /** Remembered exclusions, e.g. `no_microsoft`. */
  excludedTools?: readonly string[];
  onConnect?: (slug: string) => void;
  onPreviewCsv?: () => void;
}

const MUTED = 'var(--scene-ink-muted, var(--ml-color-text-muted))';
const OK = 'var(--ml-color-success)';
const BTN: React.CSSProperties = {
  border: '1px solid var(--scene-border, var(--ml-color-border-subtle))',
  background: 'transparent',
  color: 'var(--scene-ink, var(--ml-color-text-primary))',
  borderRadius: 999,
  padding: '0.2rem 0.7rem',
  fontSize: '0.75rem',
  fontWeight: 600,
  cursor: 'pointer',
};
const ROW: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.6rem',
  padding: '0.4rem 0',
  fontSize: '0.8125rem',
};

export function isToolExcluded(tool: SetupToolItem, excluded: readonly string[]): boolean {
  const keys = excluded.map((e) => e.trim().toLowerCase().replace(/^no_/, ''));
  return keys.includes((tool.family ?? '').toLowerCase()) || keys.includes(tool.slug.toLowerCase());
}

function StatusMark({ done }: { done: boolean }): React.ReactElement {
  return done ? (
    <Check size={14} color={OK} aria-hidden />
  ) : (
    <Circle size={14} color={MUTED} aria-hidden />
  );
}

export function PhilWorkspaceSetupCard(props: PhilWorkspaceSetupCardProps): React.ReactElement {
  const {
    orgProfileReady,
    programsReady,
    tools,
    excludedTools = [],
    onConnect,
    onPreviewCsv,
  } = props;
  const visible = tools.filter((t) => !isToolExcluded(t, excludedTools));
  const toolReady = (t: SetupToolItem): boolean => t.access !== 'needs_connect';
  const total = 2 + visible.length;
  const readyCount =
    Number(orgProfileReady) + Number(programsReady) + visible.filter(toolReady).length;

  return (
    <PhilCardShell
      testId="phil-workspace-setup-card"
      title="Workspace setup"
      badge={<span data-testid="phil-setup-ready-count">{`${readyCount}/${total}`}</span>}
      footer={
        <button
          type="button"
          data-testid="phil-setup-preview-csv"
          style={BTN}
          onClick={onPreviewCsv}
        >
          Preview CSV
        </button>
      }
    >
      <ul style={{ listStyle: 'none', margin: 0, padding: '0.5rem 1rem' }}>
        <li style={ROW} data-testid="phil-setup-org-profile" data-ready={String(orgProfileReady)}>
          <span>Org Profile &amp; 990</span>
          <StatusMark done={orgProfileReady} />
        </li>
        <li style={ROW} data-testid="phil-setup-programs" data-ready={String(programsReady)}>
          <span>Programs</span>
          <StatusMark done={programsReady} />
        </li>
        {visible.map((tool) => (
          <li key={tool.slug} style={ROW} data-testid={`phil-setup-tool-${tool.slug}`}>
            <span>{tool.name}</span>
            {tool.access === 'needs_connect' ? (
              <button
                type="button"
                style={BTN}
                data-testid={`phil-setup-connect-${tool.slug}`}
                onClick={() => onConnect?.(tool.slug)}
              >
                Connect
              </button>
            ) : (
              <span style={{ color: OK, fontSize: '0.75rem', fontWeight: 600 }}>
                {tool.access === 'shared_via_org' ? 'Shared via Org' : 'Connected'}
              </span>
            )}
          </li>
        ))}
      </ul>
    </PhilCardShell>
  );
}
