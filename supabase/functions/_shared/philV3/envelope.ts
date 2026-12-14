/**
 * Edge runtime re-export shim for the canonical Phil emit envelope contract in
 * packages/contracts/src/philEnvelope.ts.
 */
export {
  buildCompletedEnvelope,
  buildTerminalEnvelope,
  ENVELOPE_FIELD_MAP,
  isPhilV3Envelope as isPhilEnvelope,
  PHIL_V3_ENVELOPE_VERSION as PHIL_ENVELOPE_VERSION,
  type PhilEnvelopeFieldMapping,
  type PhilV3ActivityBlock as PhilActivityBlock,
  type PhilV3ActivityChange as PhilActivityChange,
  type PhilV3ActivityItem as PhilActivityItem,
  type PhilV3ActivityPerson as PhilActivityPerson,
  type PhilV3ActivityRecordRef as PhilActivityRecordRef,
  type PhilV3ActivitySpan as PhilActivitySpan,
  type PhilV3Artifacts as PhilArtifacts,
  type PhilV3BackgroundTaskBlock as PhilBackgroundTaskBlock,
  type PhilV3BackgroundTaskChannel as PhilBackgroundTaskChannel,
  type PhilV3Block as PhilBlock,
  type PhilV3BlockAccent as PhilBlockAccent,
  type PhilV3BlockKind as PhilBlockKind,
  type PhilV3CalloutBlock as PhilCalloutBlock,
  type PhilV3CalloutPerson as PhilCalloutPerson,
  type PhilV3CalloutTone as PhilCalloutTone,
  type PhilV3Card as PhilCard,
  type PhilV3CardBlock as PhilCardBlock,
  type PhilV3CardField as PhilCardField,
  type PhilV3ClarifyOption as PhilClarifyOption,
  type PhilV3ClarifyQuestion as PhilClarifyQuestion,
  type PhilV3CreationDraft as PhilCreationDraft,
  type PhilV3CreationDraftField as PhilCreationDraftField,
  type PhilV3CreationDraftFieldState as PhilCreationDraftFieldState,
  type PhilV3DeliveryBeat as PhilDeliveryBeat,
  type PhilV3DocumentBlock as PhilDocumentBlock,
  type PhilV3Envelope as PhilEnvelope,
  type PhilV3EvidenceVerdict as PhilEvidenceVerdict,
  type PhilV3Handback as PhilHandback,
  type PhilV3Message as PhilMessage,
  type PhilV3Meta as PhilMeta,
  type PhilV3MetricBlock as PhilMetricBlock,
  type PhilV3MonetaryFidelity as PhilMonetaryFidelity,
  type PhilV3ProseBlock as PhilProseBlock,
  type PhilV3RecordConsulted as PhilRecordConsulted,
  type PhilV3SendToUserMeta as PhilSendToUserMeta,
  type PhilV3SetupStepBlock as PhilSetupStepBlock,
  type PhilV3SkillRef as PhilSkillRef,
  type PhilV3Status as PhilStatus,
  type PhilV3SubAgent as PhilSubAgent,
  type PhilV3SurfaceBlock as PhilSurfaceBlock,
  type PhilV3TableBlock as PhilTableBlock,
  type PhilV3ToolInventoryBlock as PhilToolInventoryBlock,
  type PhilV3ToolInventoryOption as PhilToolInventoryOption,
  type PhilV3ValueFidelityVerdict as PhilValueFidelityVerdict,
  type PhilV3VerifyStats as PhilVerifyStats,
  type PhilV3WorkspaceAction as PhilWorkspaceAction,
  type PhilV3WorkspaceActionKind as PhilWorkspaceActionKind,
} from '../../../../packages/contracts/src/philEnvelope.ts';

// WAVE4-COMPAT: remove in W4-C1
export * from '../../../../packages/contracts/src/philEnvelope.ts';

// WAVE4-COMPAT: remove in W4-C1 (byte-identical mirror for philv3-envelope-mirror.test.ts)
// PHILV3-MIRROR-START(envelope)
// Canonical source: packages/contracts/src/philEnvelope.ts and philEnvelopeBlocks.ts
// export interface PhilV3CardField {
// export interface PhilV3Card {
// cards: PhilV3Card[];
// blocks?: PhilV3Block[];
// export type PhilV3BlockKind =
//   | 'document'
//   | 'entity_chip';
// export interface PhilV3ProseBlock {
// export interface PhilV3MetricBlock {
// export interface PhilV3TableBlock {
// export interface PhilV3CalloutBlock {
// export interface PhilV3CardBlock {
// export type PhilV3Block =
// export type PhilV3WorkspaceActionKind =
//   | 'open_file_upload'
//   | 'open_integration_connect'
//   | 'navigate_mode'
//   | 'open_creation_flow'
//   | 'open_team_invite'
//   | 'stage_standing_task'
//   | 'trigger_export'
//   | 'seed_followup';
// export interface PhilV3WorkspaceAction {
// workspaceActions?: readonly PhilV3WorkspaceAction[];
// export type PhilV3CalloutTone = 'tip' | 'warning' | 'info' | 'block';
// export interface PhilV3CalloutPerson {
//   | 'activity';
// export interface PhilV3ActivityItem {
// export interface PhilV3ActivityBlock {
// recommended?: number;
// why?: string;
// fieldKey?: string;
// export interface PhilV3CreationDraft {
// creationDraft?: PhilV3CreationDraft;
// PHILV3-MIRROR-END(envelope)
