/**
 * "How Phil did this": the plain-language process trace under a recipe-skill
 * answer (thank-you letter, appeal, impact story, grant report, board agenda,
 * and org-built skills).
 *
 * Derived ENTIRELY from what the completed message already carries (the
 * `recipe_output` draftAction the Edge recipe skill stages), so it adds no
 * envelope field and can never drift from the server: the grounded/stripped
 * sentence counts are the verify step's own numbers. The stripped count is
 * the trust moment: "removed N sentences I could not back with your data" is
 * shown plainly, never hidden. Renders nothing for non-recipe turns.
 */
import React from 'react';

/** The recipe trace payload staged by the Edge recipe skill. Fail-closed parse. */
export interface RecipeTrace {
  slug: string;
  grounded: number;
  stripped: number;
}

export function parseRecipeTrace(draftAction: unknown): RecipeTrace | null {
  if (typeof draftAction !== 'object' || draftAction === null || Array.isArray(draftAction)) {
    return null;
  }
  const d = draftAction as Record<string, unknown>;
  if (d.kind !== 'recipe_output') return null;
  const slug = typeof d.slug === 'string' && d.slug.length > 0 ? d.slug : null;
  if (!slug) return null;
  const grounded = typeof d.groundedSentences === 'number' ? d.groundedSentences : 0;
  const stripped = typeof d.strippedImpactSentences === 'number' ? d.strippedImpactSentences : 0;
  return { slug, grounded, stripped };
}

/** The verify-step sentence in honest, plain language. */
export function renderVerifyLine(trace: RecipeTrace): string {
  const kept =
    trace.grounded > 0
      ? `kept ${trace.grounded} factual sentence${trace.grounded === 1 ? '' : 's'} backed by your data`
      : 'this draft makes no factual claims about your organization';
  const removed =
    trace.stripped > 0
      ? `, and removed ${trace.stripped} sentence${trace.stripped === 1 ? '' : 's'} I could not back with your data`
      : '';
  return `Verified every claim: ${kept}${removed}.`;
}

export function PhilRecipeTraceLine({ draftAction }: { draftAction: unknown }) {
  const trace = React.useMemo(() => parseRecipeTrace(draftAction), [draftAction]);
  if (!trace) return null;

  return (
    <details
      data-testid="phil-recipe-trace"
      style={{
        marginTop: '0.55rem',
        fontSize: '0.74rem',
        color: 'var(--ml-color-text-muted, #8a8a86)',
      }}
    >
      <summary style={{ cursor: 'pointer', userSelect: 'none', fontWeight: 600 }}>
        How Phil did this
      </summary>
      <div style={{ marginTop: '0.35rem', lineHeight: 1.55 }}>
        Routed your request to <code>/{trace.slug}</code>, gathered your workspace data, and drafted
        the document. {renderVerifyLine(trace)} Delivered only what survived.
      </div>
    </details>
  );
}
