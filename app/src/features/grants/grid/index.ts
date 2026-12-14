/**
 * The Grants card page (workspace-card-grid/spec.md). `GrantWorkspaceV2` mounts
 * `GrantsCardPage` when `useGrantsCardGrid` says the organization's switch is on. Other
 * pages borrow cards through the feature barrel's lazy entry, not through this file, and
 * card cells import the page data and the open link from their own files in `grid/`.
 */
export { GrantsCardPage, useGrantsCardGrid } from './GrantsCardPage';
