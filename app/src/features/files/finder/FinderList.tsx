/**
 * The source rail and the grouped list: the two left panes of the Finder.
 *
 * Colour carries discipline, so a glance down the list says what kind of work a
 * document belongs to before a single name is read. Unfiled is grey on purpose:
 * it has not earned a colour.
 */

import type { LibraryItem } from '@api';
import { formatFileSize } from '@lib/uploadGuard';
import { accentFor, kindLabelFor, type FinderGroup, type RailEntry } from './finderModel';
import { formatLibraryDate } from '../utils/filesFormatters';
import { FT as T } from './finderTokens';

const swatch = (color: string): React.CSSProperties => ({
  width: '0.55rem',
  height: '0.55rem',
  borderRadius: '50%',
  background: color,
  flex: 'none',
});

export interface FinderRailProps {
  filed: RailEntry[];
  unfiled: RailEntry | null;
  activeKey: string | null;
  onSelect: (key: string | null) => void;
}

export function FinderRail({ filed, unfiled, activeKey, onSelect }: FinderRailProps) {
  const entry = (e: RailEntry) => {
    const on = activeKey === e.key;
    return (
      <button
        key={e.key}
        type="button"
        onClick={() => onSelect(on ? null : e.key)}
        aria-pressed={on}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          width: '100%',
          padding: '0.34rem 0.6rem',
          borderRadius: 7,
          border: 'none',
          cursor: 'pointer',
          fontSize: '0.84rem',
          textAlign: 'left',
          background: on ? T.goldSoft : 'transparent',
          color: on ? T.gold : T.ink,
          fontWeight: on ? 600 : 400,
        }}
      >
        <span style={swatch(e.accent)} />
        {e.label}
        <span style={{ marginLeft: 'auto', fontSize: '0.7rem', color: T.muted }}>{e.count}</span>
      </button>
    );
  };

  return (
    <nav
      data-testid="finder-rail"
      style={{
        borderRight: `1px solid ${T.borderSubtle}`,
        background: T.bgSurface,
        padding: '0.7rem 0.5rem',
        overflowY: 'auto',
        minWidth: 0,
      }}
    >
      <p
        style={{
          fontSize: '0.63rem',
          letterSpacing: '0.13em',
          textTransform: 'uppercase',
          color: T.muted,
          padding: '0.4rem 0.6rem 0.3rem',
          margin: 0,
          fontWeight: 600,
        }}
      >
        Disciplines
      </p>
      {filed.map(entry)}
      {unfiled ? (
        <>
          <p
            style={{
              fontSize: '0.63rem',
              letterSpacing: '0.13em',
              textTransform: 'uppercase',
              color: T.muted,
              padding: '0.7rem 0.6rem 0.3rem',
              margin: 0,
              fontWeight: 600,
            }}
          >
            Needs a home
          </p>
          {entry(unfiled)}
        </>
      ) : null}
    </nav>
  );
}

export interface FinderListProps {
  groups: FinderGroup[];
  selectedId: string | null;
  onSelect: (item: LibraryItem) => void;
}

export function FinderList({ groups, selectedId, onSelect }: FinderListProps) {
  const th: React.CSSProperties = {
    textAlign: 'left',
    fontSize: '0.64rem',
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    color: T.muted,
    fontWeight: 600,
    padding: '0.55rem 0.8rem',
    borderBottom: `1px solid ${T.borderSubtle}`,
    position: 'sticky',
    top: 0,
    background: T.card,
    zIndex: 1,
  };
  const td: React.CSSProperties = {
    padding: '0.5rem 0.8rem',
    borderBottom: `1px solid ${T.borderSubtle}`,
    verticalAlign: 'middle',
  };

  return (
    <div style={{ overflow: 'auto', minWidth: 0 }} data-testid="finder-list">
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
        <thead>
          <tr>
            <th style={th}>Name</th>
            <th style={th}>Type</th>
            <th style={th}>Saved</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <>
              <tr key={`h-${group.key}`}>
                <td
                  colSpan={3}
                  style={{
                    ...td,
                    background: T.bgSurface,
                    fontSize: '0.64rem',
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    color: T.muted,
                    fontWeight: 600,
                    padding: '0.4rem 0.8rem',
                  }}
                >
                  {group.label}
                </td>
              </tr>
              {group.items.map((item) => {
                const on = selectedId === item.id;
                return (
                  <tr
                    key={item.id}
                    data-testid="finder-row"
                    tabIndex={0}
                    aria-selected={on}
                    onClick={() => onSelect(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelect(item);
                      }
                    }}
                    style={{ cursor: 'pointer', background: on ? T.goldSoft : 'transparent' }}
                  >
                    <td style={{ ...td, color: T.ink }}>
                      <span
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.45rem',
                          minWidth: 0,
                        }}
                      >
                        <span style={swatch(accentFor(item))} />
                        <span
                          style={{
                            fontWeight: 500,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.title}
                        </span>
                      </span>
                    </td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>
                      <span
                        style={{
                          fontSize: '0.64rem',
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          padding: '0.12rem 0.4rem',
                          borderRadius: 4,
                          border: `1px solid ${accentFor(item)}`,
                          color: accentFor(item),
                        }}
                      >
                        {kindLabelFor(item)}
                      </span>
                    </td>
                    <td
                      style={{ ...td, color: T.muted, whiteSpace: 'nowrap', fontSize: '0.78rem' }}
                    >
                      {formatLibraryDate(item.createdAt) || '—'}
                      {item.fileSizeBytes ? ` · ${formatFileSize(item.fileSizeBytes)}` : ''}
                    </td>
                  </tr>
                );
              })}
            </>
          ))}
        </tbody>
      </table>
    </div>
  );
}
