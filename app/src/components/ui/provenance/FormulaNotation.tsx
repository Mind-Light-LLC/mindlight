import React from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { colors, typography } from '@styles/tokens';

/**
 * LaTeX notation rendered beside the plain-English formula, never instead of it.
 *
 * The ordering is the point. `FigureProvenance.formula` says "total cash divided
 * by average monthly spending", which is what a development director needs and
 * is strictly more useful to them than a fraction. Notation is here for the
 * other reader: the CPA or treasurer checking that our functional allocation and
 * our runway divisor are what we claim. Neither audience is served by choosing
 * one.
 *
 * Rendering rules:
 * - `throwOnError: false`, so a malformed expression degrades to the raw string
 *   in red rather than taking the panel down. A provenance popover that crashes
 *   is worse than one showing an ugly formula, because it is the surface a
 *   director opens when a figure is being challenged.
 * - `output: 'html'` and `strict: false` keep it to KaTeX's own markup with no
 *   MathML duplicate, so a screen reader reads the `aria-label` once rather than
 *   hearing the expression twice.
 * - The whole thing is `aria-hidden` with a spoken label beside it, because
 *   KaTeX's DOM read aloud is noise.
 */

export interface FormulaNotationProps {
  /** LaTeX source, without delimiters. */
  latex: string;
  /** How the expression should be SPOKEN. Required: notation is not self-describing. */
  spoken: string;
}

export default function FormulaNotation({ latex, spoken }: FormulaNotationProps) {
  const html = React.useMemo(() => {
    try {
      return katex.renderToString(latex, {
        throwOnError: false,
        output: 'html',
        strict: false,
        displayMode: false,
      });
    } catch {
      // renderToString should not throw with throwOnError:false, but a bad
      // build or a future option change should not be able to blank the panel.
      return null;
    }
  }, [latex]);

  return (
    <div
      style={{
        marginTop: '0.5rem',
        paddingTop: '0.5rem',
        borderTop: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.08))',
        fontSize: typography.base,
        color: colors.textTertiary,
        overflowX: 'auto',
      }}
    >
      <span className="sr-only">{spoken}</span>
      {html ? (
        <span aria-hidden dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <code aria-hidden style={{ fontSize: typography.sm }}>
          {latex}
        </code>
      )}
    </div>
  );
}
