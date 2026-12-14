/**
 * @module features/programs
 */
import type { ProgramsBorrowedCards } from './grid/borrowed';
export { default as ProgramsView } from './ProgramsView';

/**
 * The Programs cards other pages borrow (workspace-card-grid/pages.md: Home borrows
 * `enrolled`), with the narrow read that feeds them. Loaded with the page that borrows
 * them and never with this barrel, so borrowing never loads the Programs page.
 */
export const loadProgramsBorrowedCards = (): Promise<ProgramsBorrowedCards> =>
  // eslint-disable-next-line no-restricted-syntax -- the borrowed modules and their read load with the first page that borrows them, not with every surface that imports this barrel
  import('./grid/borrowed').then((borrowed) => borrowed.programsBorrowedCards());
export type { ProgramsBorrowedCards, ProgramsBorrowedDataProps } from './grid/borrowed';
/**
 * Both sub-tab catalogs (the classic bar and the flag-gated portfolio bar),
 * exported so `workspaceRegistry.navigable.test.ts` can hold every
 * `programs:<subTab>` Phil target to a tab this body renders.
 */
export { PROGRAM_TAB_GROUPS, PORTFOLIO_TAB_GROUPS } from './programs-view/constants';
export {
  PROGRAM_WORKSPACE_BOOT_STORAGE_KEY,
  PROGRAM_WORKSPACE_SOURCE_KIND,
  PROGRAM_WORKSPACE_TAB_PREFIX,
  buildProgramWorkspaceTabId,
  parseProgramIdFromWorkspaceTab,
} from '@lib/programWorkspace.constants';

export { getCampaignLinkedProgramId } from './utils/getCampaignLinkedProgramId';
export { isProgramWebsiteImported } from './utils/isProgramWebsiteImported';

import {
  buildProgramSpineFromRow,
  bumpSpineRevision,
  seedArtifactContentFromSpine,
} from './artifacts/seedArtifactFromSpine';
import type { ProgramTemplateModule, TemplateSeed } from './templates';

export { seedArtifactContentFromSpine };
void [
  buildProgramSpineFromRow,
  bumpSpineRevision,
  null as unknown as [ProgramTemplateModule, TemplateSeed],
];
export {
  isArtifactTypePublishable,
  INTERNAL_ONLY_ARTIFACT_TYPES,
} from './artifacts/programArtifactTypes';

// Creation Studio (Blueprint sheet) contract + preview, exported for the Phil
// staged-creation companion spec and the Tasks-approvals surface to consume via
// this barrel (no deep imports).
export {
  PROGRAM_DRAFT_CONTRACT,
  toCreateData,
  toUpdateData,
} from './blueprint/programDraftContract';
export type { ProgramDraftPayload } from './blueprint/programDraftContract';
export { ProgramDraftPreview } from './blueprint/ProgramDraftPreview';
export type { ProgramDraftPreviewProps } from './blueprint/ProgramDraftPreview';
