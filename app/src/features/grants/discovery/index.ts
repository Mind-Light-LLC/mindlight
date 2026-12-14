/**
 * Discovery feedback: the ruled-out list and the typed corrections to it.
 *
 * Exported through the feature barrel only (`src/features/grants/index.ts`);
 * nothing outside the feature imports these paths directly.
 */
export { default as RuledOutList } from './RuledOutList';
export type { RuledOutListProps } from './RuledOutList';
export { default as NotRelevantMenu } from './NotRelevantMenu';
export type { NotRelevantMenuProps } from './NotRelevantMenu';
export * from './ruledOutModel';
export * from './discoveryFeedbackModel';
export { useDiscoveryDismissals } from './useDiscoveryDismissals';
export type { UseDiscoveryDismissalsResult } from './useDiscoveryDismissals';
export { default as DiscoveryFeedbackPanel } from './DiscoveryFeedbackPanel';
export type { DiscoveryFeedbackPanelProps } from './DiscoveryFeedbackPanel';
