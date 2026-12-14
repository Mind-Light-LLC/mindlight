/**
 * Default fixture spec demonstrating all 7 canonical pop-up stencils and live
 * cross-workspace hopping across Programs, Grants, Donors, Finances, and Compliance
 * rendered directly through production `WorkspaceCardPage` and `CanonicalCardPopup`.
 */
import type { RealReactMockupSpec } from './canonicalMockupSpecAdapter';
import { DEFAULT_MOCKUP_PAGES_PROGRAMS_GRANTS } from './defaultCanonicalMockupPagesA';
import { DEFAULT_MOCKUP_PAGES_DONORS_FINANCE } from './defaultCanonicalMockupPagesB';
import { DEFAULT_MOCKUP_PAGES_COMPLIANCE } from './defaultCanonicalMockupPagesC';

export const DEFAULT_CANONICAL_MOCKUP_SPEC: RealReactMockupSpec = {
  title: 'Canonical Stencil Studio (Production React Components)',
  defaultPage: 'programs',
  defaultCardKey: 'directory',
  pages: [
    ...DEFAULT_MOCKUP_PAGES_PROGRAMS_GRANTS,
    ...DEFAULT_MOCKUP_PAGES_DONORS_FINANCE,
    ...DEFAULT_MOCKUP_PAGES_COMPLIANCE,
  ],
};
