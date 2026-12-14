import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { WorkspaceDrawerShell } from '@components/ui/stencils';
import { brand, ink, line, radius, surface, typography } from '@styles/tokens';
import { WidgetLibraryCard } from './WidgetLibraryCard';
import type { LibraryItem } from './WidgetLibraryCard';
import type { BuiltInWorkflow } from './workflowCatalog';

export type WidgetLibraryState =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; templates: readonly LibraryItem[]; truncated: boolean };

export interface WidgetLibraryProps {
  workspaceLabel: string;
  state: WidgetLibraryState;
  installedTemplateIds: ReadonlySet<string>;
  addingId: string | null;
  onAdd: (templateId: string) => void;
  builtIn?: readonly BuiltInWorkflow[];
  onOpenBuiltIn?: (key: string) => void;
  onBuild?: () => void;
  onClose: () => void;
}

type Source = 'built_in' | 'team' | 'shared';
type KindFilter = 'all' | 'tool' | 'task' | 'kit';

const kinds: readonly { key: KindFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'tool', label: 'Tools' },
  { key: 'task', label: 'Tasks' },
  { key: 'kit', label: 'Kits' },
];

const filterButton = (selected: boolean): CSSProperties => ({
  minHeight: 44,
  padding: '0.45rem 0.85rem',
  border: `1px solid ${selected ? brand.gold : line.base}`,
  borderRadius: radius.pill,
  background: selected ? surface.paper : surface.raised,
  color: ink[900],
  fontSize: typography.sm,
  fontWeight: selected ? typography.bold : typography.semibold,
  cursor: 'pointer',
});

const sourceButton = (selected: boolean): CSSProperties => ({
  minHeight: 44,
  padding: '0.6rem 0',
  marginRight: '1.2rem',
  border: 0,
  borderBottom: `2px solid ${selected ? brand.gold : 'transparent'}`,
  background: 'transparent',
  color: selected ? ink[900] : ink[600],
  fontSize: typography.sm,
  fontWeight: selected ? typography.bold : typography.semibold,
  cursor: 'pointer',
});

export function WidgetLibrary({
  workspaceLabel,
  state,
  installedTemplateIds,
  addingId,
  onAdd,
  builtIn = [],
  onOpenBuiltIn,
  onBuild,
  onClose,
}: WidgetLibraryProps) {
  const [source, setSource] = useState<Source>(onOpenBuiltIn ? 'built_in' : 'team');
  const [kind, setKind] = useState<KindFilter>('all');
  const [search, setSearch] = useState('');
  const needle = search.trim().toLocaleLowerCase();
  const items = useMemo(() => {
    if (state.status !== 'ready') return [];
    return state.templates.filter(
      (item) =>
        item.source === source &&
        (kind === 'all' || item.kind === kind) &&
        (!needle || `${item.name} ${item.summary}`.toLocaleLowerCase().includes(needle)),
    );
  }, [state, source, kind, needle]);
  const builtInMatches = useMemo(
    () =>
      builtIn.filter(
        (item) => !needle || `${item.title} ${item.summary}`.toLocaleLowerCase().includes(needle),
      ),
    [builtIn, needle],
  );

  return (
    <WorkspaceDrawerShell
      open
      onClose={onClose}
      title="Add a widget"
      subtitle={workspaceLabel}
      eyebrow="Workspace library"
      width="520px"
      style={{ background: surface.raised }}
    >
      <p style={{ margin: 0, color: ink[700], fontSize: typography.sm, lineHeight: 1.6 }}>
        Open an existing workflow, use a setup your team made, or add a reviewed one shared by
        another nonprofit. Every action uses this organization’s existing record.
      </p>
      {onBuild ? (
        <button
          type="button"
          onClick={onBuild}
          style={{
            alignSelf: 'flex-start',
            minHeight: 44,
            padding: '0.6rem 0.9rem',
            border: `1px solid ${brand.gold}`,
            borderRadius: radius.md,
            background: surface.paper,
            color: ink[900],
            font: 'inherit',
            fontSize: typography.sm,
            fontWeight: typography.bold,
            cursor: 'pointer',
          }}
        >
          Build with Phil
        </button>
      ) : null}
      <nav aria-label="Widget sources" style={{ borderBottom: `1px solid ${line.base}` }}>
        {onOpenBuiltIn ? (
          <button
            type="button"
            aria-pressed={source === 'built_in'}
            style={sourceButton(source === 'built_in')}
            onClick={() => setSource('built_in')}
          >
            Built in
          </button>
        ) : null}
        <button
          type="button"
          aria-pressed={source === 'team'}
          style={sourceButton(source === 'team')}
          onClick={() => setSource('team')}
        >
          Your team
        </button>
        <button
          type="button"
          aria-pressed={source === 'shared'}
          style={sourceButton(source === 'shared')}
          onClick={() => setSource('shared')}
        >
          Shared
        </button>
      </nav>
      <div>
        <label
          htmlFor="widget-library-search"
          style={{
            display: 'block',
            marginBottom: '0.45rem',
            color: ink[700],
            fontSize: typography.sm,
            fontWeight: typography.bold,
          }}
        >
          Search widgets
        </label>
        <input
          id="widget-library-search"
          type="search"
          placeholder="Search by job or record"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          style={{
            width: '100%',
            minHeight: 44,
            padding: '0.6rem 0.8rem',
            border: `1px solid ${line.base}`,
            borderRadius: radius.md,
            background: surface.raised,
            color: ink[900],
            font: 'inherit',
          }}
        />
      </div>
      {source !== 'built_in' ? (
        <div
          aria-label="Widget types"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}
        >
          {kinds.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={kind === option.key}
              style={filterButton(kind === option.key)}
              onClick={() => setKind(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
      {source === 'built_in' ? (
        builtInMatches.length === 0 ? (
          <p style={{ color: ink[600] }}>No matching workflows</p>
        ) : (
          <div style={{ display: 'grid', gap: '0.8rem' }}>
            {builtInMatches.map((item) => (
              <article
                key={item.key}
                style={{
                  padding: '1rem',
                  border: `1px solid ${line.base}`,
                  borderRadius: radius.lg,
                  background: surface.raised,
                }}
              >
                <h4
                  style={{
                    margin: 0,
                    color: ink[900],
                    fontFamily: typography.serif,
                    fontSize: typography.lg,
                  }}
                >
                  {item.title}
                </h4>
                <p style={{ color: ink[700], fontSize: typography.sm }}>{item.summary}</p>
                <button
                  type="button"
                  style={filterButton(false)}
                  onClick={() => onOpenBuiltIn?.(item.key)}
                >
                  Open workflow
                </button>
              </article>
            ))}
          </div>
        )
      ) : state.status === 'loading' ? (
        <p role="status" style={{ color: ink[600] }}>
          Loading widget library
        </p>
      ) : state.status === 'error' ? (
        <div
          role="alert"
          style={{ padding: '1.2rem', border: `1px solid ${line.base}`, borderRadius: radius.md }}
        >
          <p style={{ margin: '0 0 0.8rem', color: ink[900] }}>Could not load widget library</p>
          <button type="button" onClick={state.retry} style={filterButton(false)}>
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <p style={{ color: ink[600] }}>No matching widgets</p>
      ) : (
        <div style={{ display: 'grid', gap: '0.8rem' }}>
          {items.map((item) => (
            <WidgetLibraryCard
              key={item.id}
              item={item}
              installed={installedTemplateIds.has(item.id)}
              adding={addingId === item.id}
              busy={addingId !== null}
              onAdd={onAdd}
            />
          ))}
        </div>
      )}
      {state.status === 'ready' && state.truncated ? (
        <p role="status" style={{ color: ink[600], fontSize: typography.sm }}>
          Showing the first 200 setups from each source.
        </p>
      ) : null}
    </WorkspaceDrawerShell>
  );
}
