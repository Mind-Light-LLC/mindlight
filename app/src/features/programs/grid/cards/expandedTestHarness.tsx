/**
 * Test-only harness: draws a Programs card's expanded stencil through the real
 * `ExpandedStencilSurface` over a page data value, settled, so a card test can read the
 * body and run `assertZeroBubbleOverflow` on it. Never imported by production code.
 */
import { render, type RenderResult } from '@testing-library/react';
import {
  ExpandedStencilSurface,
  type CardModule,
  type ExpandedStencilContext,
} from '@features/widgets';
import { ProgramsPageDataValue } from '../data/programsPageContext';
import type { ProgramsPageData } from '../data/programsPageData';

export interface ExpandedDrawOptions {
  visibility?: 'full' | 'summary';
  readOnlyActor?: string | null;
  collapse?: () => void;
  open?: (key: string) => void;
  onDataMutated?: (keys?: readonly string[]) => void;
  initialFilter?: ExpandedStencilContext['initialFilter'];
}

/** The context the overlay would hand the card's model hook. */
export function expandedContextFor(
  module: CardModule,
  opts: ExpandedDrawOptions = {},
): ExpandedStencilContext {
  return {
    card: module.card,
    page: 'programs',
    visibility: opts.visibility ?? 'full',
    orgKey: 'org-1',
    initialFilter: opts.initialFilter,
    readOnlyActor: opts.readOnlyActor ?? null,
    collapse: opts.collapse ?? (() => undefined),
    open: opts.open ?? (() => undefined),
    onDataMutated: opts.onDataMutated,
  };
}

/** Draws `module.expanded` in place, as the Programs page would, over `data`. */
export function drawExpanded(
  module: CardModule,
  data: ProgramsPageData,
  opts: ExpandedDrawOptions = {},
): RenderResult {
  const stencil = module.expanded;
  if (!stencil) throw new Error(`${module.card.key} declares no expanded stencil.`);
  return render(
    <ProgramsPageDataValue value={data}>
      <ExpandedStencilSurface
        stencil={stencil}
        context={expandedContextFor(module, opts)}
        title={module.card.title}
        icon={module.icon}
        page="programs"
        motion="settled"
      />
    </ProgramsPageDataValue>,
  );
}

/** A worst-case name: long enough to wrap twice in any bubble. */
export const STRESS_PROGRAM_NAME =
  'Eastside Intergenerational Food Security and Community Wellness Collaborative Program';
