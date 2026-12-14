import { useState } from 'react';
import { DOCS_SECTIONS } from '../docsContent';
import { docs } from '../docsStyles';
import { groupAnchor } from '../filterReference';
import type { ApiReferenceGroup } from '../referenceTypes';

type DocsNavProps = {
  groups: readonly ApiReferenceGroup[];
  query: string;
  onQueryChange: (query: string) => void;
  /** Wide: always open and sticky. Narrow: collapsed behind a toggle. */
  wide: boolean;
};

/** The left nav: section links, the reference search, and one link per matching route. */
export function DocsNav({ groups, query, onQueryChange, wide }: DocsNavProps) {
  const [open, setOpen] = useState(false);
  const expanded = wide || open;
  const close = () => {
    if (!wide) setOpen(false);
  };

  return (
    <nav aria-label="Developer docs" style={{ ...docs.nav, ...(wide ? docs.navSticky : {}) }}>
      {wide ? null : (
        <button
          type="button"
          style={docs.navToggle}
          aria-expanded={open}
          aria-controls="developer-docs-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Hide contents' : 'Contents'}
        </button>
      )}
      <label htmlFor="developer-docs-search" style={{ ...docs.navGroup, display: 'block' }}>
        Search the reference
      </label>
      <input
        id="developer-docs-search"
        type="search"
        style={docs.search}
        placeholder="Search routes, for example grants"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
      />
      {expanded ? (
        <div id="developer-docs-nav">
          <ul style={docs.navList}>
            {DOCS_SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} style={docs.navLink} onClick={close}>
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
          {groups.map((group) => (
            <div key={group.tag}>
              <a
                href={`#${groupAnchor(group.tag)}`}
                style={{ ...docs.navGroup, display: 'block', textDecoration: 'none' }}
                onClick={close}
              >
                {group.tag}
              </a>
              <ul style={docs.navList}>
                {group.operations.map((op) => (
                  <li key={op.id}>
                    <a
                      href={`#${op.id}`}
                      style={{ ...docs.navLink, fontSize: '0.8rem' }}
                      onClick={close}
                    >
                      {op.summary}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </nav>
  );
}
