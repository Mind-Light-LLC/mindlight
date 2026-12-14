/**
 * Deterministic prompt render. Pure function: same input always yields the same
 * string. Sections render in their declared (`order`) position regardless of the
 * priority order used for budgeting, so the prompt layout is stable and testable.
 */
import type { AllocatedSection } from './types.ts';

export interface RenderInput {
  preamble: string;
  sections: AllocatedSection[];
  userRequest: string;
}

export function renderPhilPrompt({ preamble, sections, userRequest }: RenderInput): string {
  const blocks = [...sections]
    .sort((a, b) => a.order - b.order)
    .map((s) => `## ${s.title}\n${s.body}`);

  return [preamble.trim(), '', ...blocks, '', 'USER REQUEST:', userRequest.trim()]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}
