import React from 'react';

/**
 * The last row of the homepage search dropdown: the way through for a
 * nonprofit the registers do not list.
 *
 * Its own component because the landing page had grown past the modularity
 * target carrying it inline, and because the rule it encodes is easy to lose in
 * a render prop: it renders ONLY when the search actually answered. On a failed
 * search the picker shows its own retry row, and offering "add it yourself"
 * beside that would tell a real organization it is not listed when the truth is
 * that we could not reach the registers. The caller owns that condition; this
 * component owns the look and the click.
 */
export interface NotListedFooterLinkProps {
  /** Carried into manual entry so nobody retypes the name they just typed. */
  query: string;
  onClick: (query: string) => void;
}

export function NotListedFooterLink({ query, onClick }: NotListedFooterLinkProps): JSX.Element {
  return (
    <button
      type="button"
      data-testid="landing-not-listed"
      // The dropdown dismisses on outside mousedown and this footer is portaled
      // with it; preventing default is what keeps the click from being eaten.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onClick(query)}
      style={{
        display: 'block',
        width: '100%',
        marginTop: '0.45rem',
        padding: '0.7rem 1rem',
        fontSize: '13.5px',
        color: '#4a443d',
        background: 'none',
        border: 'none',
        borderTop: '1px solid #eee9dd',
        textAlign: 'center',
        textDecoration: 'underline',
        textDecorationColor: '#c9c2b4',
        textUnderlineOffset: '3px',
        cursor: 'pointer',
      }}
    >
      Don’t see your nonprofit? Add it yourself in two minutes
    </button>
  );
}
