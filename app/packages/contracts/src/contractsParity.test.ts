import { describe, expect, it } from 'vitest';
import * as contracts from '../mod.ts';
import type {
  ActionAutonomyLevel,
  ActionExecutionRuntime,
  ActionFieldSpec,
  ActionRiskClass,
  ActionStageTier,
  EntityContractSpec,
  EntityFieldKind,
  EntityFieldSpec,
  PhilActionContractSpec,
} from '../mod.ts';
import * as srcProgramCase from '../../../src/lib/programCaseV1.ts';
import type {
  ParseProgramCaseResult,
  ProgramCaseFieldKind,
  ProgramCaseFieldV1,
  ProgramCaseServiceV1,
  ProgramCaseStageV1,
  ProgramCaseV1,
} from '../../../src/lib/programCaseV1.ts';
import * as srcProgramSpec from '../../../src/lib/programSpecV1.ts';
import type { ProgramSpecV1, ProgramWorkspaceHintsV1 } from '../../../src/lib/programSpecV1.ts';
import * as srcOperatingScale from '../../../src/utils/operatingScaleClassifier.ts';
import type {
  OperatingScale,
  ScaleEvidence,
  ScaleVerdict,
  ServiceAreaVerdict,
} from '../../../src/utils/operatingScaleClassifier.ts';
import * as srcPhilOutcome from '../../../src/types/philOutcome.ts';
import type {
  Divergence,
  DivergenceKind,
  OutcomeActionKind,
  PhilActionOutcomeEvent,
  PhilPredictionFeedback,
  RecordOutcomeInput,
  SourceAttribution,
  VerificationLevel,
} from '../../../src/types/philOutcome.ts';
import * as srcPhilEnvelope from '../../../src/types/philEnvelope.ts';
import type {
  PhilActivityBlock,
  PhilActivityItem,
  PhilArtifacts,
  PhilBlock,
  PhilBlockAccent,
  PhilBlockKind,
  PhilCalloutBlock,
  PhilCalloutPerson,
  PhilCalloutTone,
  PhilCard,
  PhilCardBlock,
  PhilCardField,
  PhilChunkLocator,
  PhilCitation,
  PhilCitationKind,
  PhilClarifyOption,
  PhilClarifyQuestion,
  PhilCreationDraft,
  PhilDocumentBlock,
  PhilEnvelope,
  PhilEvidenceVerdict,
  PhilHandback,
  PhilLedgerTable,
  PhilMessage,
  PhilMeta,
  PhilMetricBlock,
  PhilMonetaryFidelity,
  PhilProseBlock,
  PhilRecordConsulted,
  PhilSetupStepBlock,
  PhilSkillRef,
  PhilSourceClass,
  PhilStatus,
  PhilSubAgent,
  PhilSurfaceBlock,
  PhilTableBlock,
  PhilToolInventoryBlock,
  PhilToolInventoryOption,
  PhilValueFidelityVerdict,
  PhilVerifyStats,
  PhilWorkspaceAction,
  PhilWorkspaceActionKind,
} from '../../../src/types/philEnvelope.ts';
import type {
  GrantApprovalActionPayload as ContractsGrantApprovalActionPayload,
  GrantApprovalDecision as ContractsGrantApprovalDecision,
  GrantApprovalDraftAction as ContractsGrantApprovalDraftAction,
  GrantApprovalReviewerRole as ContractsGrantApprovalReviewerRole,
  LamActionKind as ContractsLamActionKind,
  LamRiskClass as ContractsLamRiskClass,
  PhilChunkLocator as ContractsPhilChunkLocator,
  PhilCitation as ContractsPhilCitation,
  PhilCitationKind as ContractsPhilCitationKind,
  PhilEnvelope as ContractsPhilEnvelope,
  PhilEnvelopeFieldMapping,
  PhilLedgerTable as ContractsPhilLedgerTable,
  PhilSourceClass as ContractsPhilSourceClass,
  TaskActionV1 as ContractsTaskActionV1,
} from '../mod.ts';
import * as srcActionKinds from '../../../src/features/phil/lam/catalog/actionKinds.ts';
import * as srcRiskPolicy from '../../../src/features/phil/lam/catalog/riskPolicy.ts';
import * as srcFetchContext from '../../../src/features/phil/lam/catalog/targets/fetchContext.ts';
import * as srcFormPatch from '../../../src/features/phil/lam/catalog/targets/formPatch.ts';
import * as srcModals from '../../../src/features/phil/lam/catalog/targets/modals.ts';
import * as srcTaskActionVersion from '../../../src/features/phil/lam/schema/taskActionVersion.ts';
import type {
  GrantApprovalActionPayload,
  GrantApprovalDecision,
  GrantApprovalDraftAction,
  GrantApprovalReviewerRole,
  LamActionKind,
  LamRiskClass,
  TaskActionV1,
} from '../../../src/features/phil/lam/schema/taskActionTypes.ts';

describe('packages/contracts src shim reference and behavior parity', () => {
  it('re-exports identical references from src/lib/programCaseV1.ts', () => {
    expect(srcProgramCase.PROGRAM_CASE_VERSION).toBe(contracts.PROGRAM_CASE_VERSION);
    expect(srcProgramCase.PROGRAM_CASE_MAX_SERVICES).toBe(contracts.PROGRAM_CASE_MAX_SERVICES);
    expect(srcProgramCase.PROGRAM_CASE_MAX_STAGES).toBe(contracts.PROGRAM_CASE_MAX_STAGES);
    expect(srcProgramCase.PROGRAM_CASE_MAX_FIELDS).toBe(contracts.PROGRAM_CASE_MAX_FIELDS);
    expect(srcProgramCase.PROGRAM_CASE_DEFAULT_PERSON_NOUN).toBe(
      contracts.PROGRAM_CASE_DEFAULT_PERSON_NOUN,
    );
    expect(srcProgramCase.PROGRAM_CASE_FIELD_KINDS).toBe(contracts.PROGRAM_CASE_FIELD_KINDS);
    expect(srcProgramCase.parseProgramCaseV1).toBe(contracts.parseProgramCaseV1);
    expect(srcProgramCase.parseProgramCaseFromWorkspaceConfig).toBe(
      contracts.parseProgramCaseFromWorkspaceConfig,
    );
    expect(srcProgramCase.findProgramCaseService).toBe(contracts.findProgramCaseService);
    expect(srcProgramCase.programCasePersonNoun).toBe(contracts.programCasePersonNoun);

    const fieldKind: ProgramCaseFieldKind = 'select';
    const service: ProgramCaseServiceV1 = { id: 'meal_box', label: 'Meal box', unit: 'box' };
    const stage: ProgramCaseStageV1 = { id: 'enrolled', label: 'Enrolled', terminal: false };
    const intakeField: ProgramCaseFieldV1 = {
      id: 'dietary',
      label: 'Dietary preference',
      kind: fieldKind,
      options: ['Standard', 'Vegetarian'],
    };
    const raw: ProgramCaseV1 = {
      caseVersion: 1,
      personNoun: 'neighbor',
      services: [service],
      stages: [stage],
      intakeFields: [intakeField],
    };
    const parsed: ParseProgramCaseResult = srcProgramCase.parseProgramCaseV1(raw);
    expect(parsed).toEqual(contracts.parseProgramCaseV1(raw));
    expect(parsed.ok).toBe(true);
    expect(srcProgramCase.findProgramCaseService(parsed.caseConfig, 'MEAL_BOX')?.unit).toBe('box');
    expect(srcProgramCase.programCasePersonNoun(parsed.caseConfig)).toBe('neighbor');
  });

  it('re-exports identical references and union helpers from src/lib/programSpecV1.ts', () => {
    expect(srcProgramSpec.PROGRAM_SPEC_VERSION).toBe(contracts.PROGRAM_SPEC_VERSION);
    expect(srcProgramSpec.PROGRAM_WORKSPACE_TAB_ALLOWLIST).toBe(
      contracts.PROGRAM_WORKSPACE_TAB_ALLOWLIST,
    );
    expect(srcProgramSpec.isUuid).toBe(contracts.isUuid);
    expect(srcProgramSpec.isProgramSpecUuid).toBe(contracts.isProgramSpecUuid);
    expect(srcProgramSpec.normalizeProgramTabs).toBe(contracts.normalizeProgramTabs);
    expect(srcProgramSpec.createEmptyWorkspaceHints).toBe(contracts.createEmptyWorkspaceHints);
    expect(srcProgramSpec.parseProgramSpecV1).toBe(contracts.parseProgramSpecV1);
    expect(srcProgramSpec.coerceExtractionToProgramSpec).toBe(
      contracts.coerceExtractionToProgramSpec,
    );

    const sampleUuid = '123e4567-e89b-12d3-a456-426614174000';
    expect(srcProgramSpec.isProgramSpecUuid(sampleUuid)).toBe(true);
    expect(srcProgramSpec.isUuid(sampleUuid)).toBe(true);
    expect(srcProgramSpec.isProgramSpecUuid('not-a-uuid')).toBe(false);

    const hints: ProgramWorkspaceHintsV1 = srcProgramSpec.createEmptyWorkspaceHints();
    expect(hints.suggestedTabIds).toEqual(['programs', 'campaigns']);
    expect(srcProgramSpec.normalizeProgramTabs(['grants:list', 'unknown_tab'])).toEqual({
      tabs: ['grants'],
      issues: ['Unknown workspace tab "unknown_tab".'],
    });

    const coerced: ProgramSpecV1 = srcProgramSpec.coerceExtractionToProgramSpec(
      {
        name: 'Community Pantry',
        campaignId: sampleUuid,
        eventIds: [sampleUuid],
        suggestedDashboardTabIds: ['programs', 'grants'],
      },
      {
        validCampaignIds: new Set([sampleUuid]),
        validEventIds: new Set(),
      },
    );
    expect(coerced.campaignId).toBe(sampleUuid);
    expect(coerced.eventIds).toEqual([]);
    expect(coerced.workspaceHints.suggestedTabIds).toEqual(['programs', 'grants']);
  });

  it('re-exports identical references from src/utils/operatingScaleClassifier.ts', () => {
    expect(srcOperatingScale.normalizeForTokens).toBe(contracts.normalizeForTokens);
    expect(srcOperatingScale.scaleCeilingForRevenue).toBe(contracts.scaleCeilingForRevenue);
    expect(srcOperatingScale.readServiceArea).toBe(contracts.readServiceArea);
    expect(srcOperatingScale.classifyOperatingScale).toBe(contracts.classifyOperatingScale);

    const area: ServiceAreaVerdict | null = srcOperatingScale.readServiceArea('Los Angeles County');
    expect(area).toEqual({ scale: 'regional', kind: 'scope_word' });

    const evidence: ScaleEvidence = {
      name: 'PASADENA HUMANE SOCIETY',
      city: 'Pasadena',
      revenue: 15_000_000,
    };
    const verdict: ScaleVerdict = srcOperatingScale.classifyOperatingScale(evidence);
    const expectedScale: OperatingScale = 'local';
    expect(verdict).toEqual(contracts.classifyOperatingScale(evidence));
    expect(verdict.scale).toBe(expectedScale);
  });

  it('re-exports identical references from src/types/philOutcome.ts', () => {
    expect(srcPhilOutcome.validateRecordOutcomeInput).toBe(contracts.validateRecordOutcomeInput);

    const level: VerificationLevel = 'L2';
    const attribution: SourceAttribution = {
      source: 'cross_source',
      source_ref: 'grant:award:1',
      source_confidence: 'high',
      ingested_at: '2026-11-30T00:00:00.000Z',
      evidence: 'Award letter signed',
      verification_level: level,
    };
    const kind: OutcomeActionKind = 'grant_outcome';
    const input: RecordOutcomeInput = {
      nonprofit_id: 'np-100',
      grant_application_id: 'app-200',
      action_kind: kind,
      actual: 50000,
      predicted: 45000,
      verification_level: level,
      source_attribution: attribution,
    };
    const divergenceKind: DivergenceKind = 'amount';
    const divergence: Divergence = {
      kind: divergenceKind,
      magnitude: 5000,
      signed_error: 5000,
    };
    const event: PhilActionOutcomeEvent = {
      nonprofit_id: input.nonprofit_id,
      run_id: null,
      work_item_id: null,
      action_kind: input.action_kind,
      predicted: input.predicted,
      actual: input.actual,
      verification_level: input.verification_level,
      source_attribution: input.source_attribution,
      measurement_period: null,
    };
    const feedback: PhilPredictionFeedback = {
      outcome_id: 'out-1',
      nonprofit_id: event.nonprofit_id,
      run_id: null,
      predicted_value: event.predicted,
      actual_value: event.actual,
      divergence,
      verification_level: level,
      learning_weight: 0.6,
    };

    expect(feedback.divergence.magnitude).toBe(5000);
    expect(srcPhilOutcome.validateRecordOutcomeInput(input)).toEqual(
      contracts.validateRecordOutcomeInput(input),
    );
  });
});

describe('packages/contracts ontology helpers', () => {
  it('defines and freezes a valid EntityContractSpec with defaults', () => {
    const kind: EntityFieldKind = 'enum';
    const statusField: EntityFieldSpec<'status'> = {
      key: 'status',
      label: 'Grant Status',
      kind,
      required: true,
      options: ['draft', 'submitted', 'awarded'],
    };
    const spec: EntityContractSpec<'grant_application'> = contracts.defineEntityContract({
      entity: 'grant_application',
      domain: 'grants',
      table: 'grant_applications',
      fields: [
        { key: 'title', label: 'Application Title', kind: 'string', required: true },
        statusField,
      ],
    });

    expect(spec.entity).toBe('grant_application');
    expect(spec.primaryKey).toBe('id');
    expect(spec.tenantScoped).toBe(true);
    expect(spec.fields).toHaveLength(2);
    expect(Object.isFrozen(spec)).toBe(true);
    expect(Object.isFrozen(spec.fields)).toBe(true);
    expect(Object.isFrozen(spec.fields[1]?.options)).toBe(true);
  });

  it('rejects malformed EntityContractSpec definitions', () => {
    expect(() =>
      contracts.defineEntityContract({
        entity: '   ',
        domain: 'grants',
        table: 'grant_applications',
        fields: [],
      }),
    ).toThrow(/non-empty/);

    expect(() =>
      contracts.defineEntityContract({
        entity: 'donor',
        domain: 'donors_gifts',
        table: 'donors',
        fields: [
          { key: 'email', label: 'Email', kind: 'string' },
          { key: 'email', label: 'Duplicate Email', kind: 'string' },
        ],
      }),
    ).toThrow(/duplicate field key/);

    expect(() =>
      contracts.defineEntityContract({
        entity: 'donor',
        domain: 'donors_gifts',
        table: 'donors',
        fields: [{ key: 'tier', label: 'Tier', kind: 'enum', options: [] }],
      }),
    ).toThrow(/non-empty options/);
  });

  it('defines and freezes a valid PhilActionContractSpec with fail-closed defaults', () => {
    const amountField: ActionFieldSpec<'amountCents'> = {
      key: 'amountCents',
      label: 'Award Amount',
      kind: 'currency_cents',
      required: true,
    };
    const action: PhilActionContractSpec<'record_awarded_grant'> = contracts.defineActionContract({
      name: 'record_awarded_grant',
      title: 'Record awarded grant',
      domain: 'grants',
      entity: 'grant_application',
      fields: [amountField],
      keywords: [' award ', 'grant'],
    });

    const expectedRuntime: ActionExecutionRuntime = 'edge';
    const expectedRisk: ActionRiskClass = 'commits_on_approve';
    const expectedTier: ActionStageTier = 0;
    const expectedAutonomy: ActionAutonomyLevel = 'approve';

    expect(action.runtime).toBe(expectedRuntime);
    expect(action.risk).toBe(expectedRisk);
    expect(action.stageTier).toBe(expectedTier);
    expect(action.autonomyLevel).toBe(expectedAutonomy);
    expect(action.keywords).toEqual(['award', 'grant']);
    expect(Object.isFrozen(action)).toBe(true);
    expect(Object.isFrozen(action.fields)).toBe(true);
    expect(Object.isFrozen(action.keywords)).toBe(true);

    const unrestricted = contracts.defineActionContract({
      name: 'draft_appeal',
      title: 'Draft donor appeal',
      domain: 'donors_gifts',
      risk: 'draft',
      stageTier: 'unrestricted',
      autonomyLevel: 'suggest',
      runtime: 'dual',
      fields: [{ key: 'prompt', label: 'Prompt', kind: 'string' }],
    });
    expect(unrestricted.stageTier).toBe('unrestricted');
    expect(unrestricted.risk).toBe('draft');
  });
});

describe('packages/contracts LAM and Phil envelope parity', () => {
  it('re-exports identical LAM schema, target catalogs, and risk helpers across src shims', () => {
    expect(srcTaskActionVersion.TASK_ACTION_SCHEMA_VERSION).toBe(
      contracts.TASK_ACTION_SCHEMA_VERSION,
    );
    expect(srcActionKinds.LAM_ACTION_KINDS).toBe(contracts.LAM_ACTION_KINDS);
    expect(srcActionKinds.isLamActionKind).toBe(contracts.isLamActionKind);
    expect(srcModals.LAM_OPEN_MODAL_TARGETS).toBe(contracts.LAM_OPEN_MODAL_TARGETS);
    expect(srcFormPatch.LAM_FORM_PATCH_TARGETS).toBe(contracts.LAM_FORM_PATCH_TARGETS);
    expect(srcFormPatch.isValidFormPatchTarget).toBe(contracts.isValidFormPatchTarget);
    expect(srcFormPatch.validateFormPatchArgs).toBe(contracts.validateFormPatchArgs);
    expect(srcFetchContext.LAM_FETCH_CONTEXT_TARGETS).toBe(contracts.LAM_FETCH_CONTEXT_TARGETS);
    expect(srcFetchContext.isValidFetchContextTarget).toBe(contracts.isValidFetchContextTarget);
    expect(srcFetchContext.validateFetchContextArgs).toBe(contracts.validateFetchContextArgs);
    expect(srcRiskPolicy.riskIsAcceptable).toBe(contracts.riskIsAcceptable);

    expect(contracts.isValidOpenModalTarget('program_work_builder')).toBe(true);
    expect(contracts.isValidOpenModalTarget('unknown_modal')).toBe(false);
    expect(srcFormPatch.isValidFormPatchTarget('domain_intake')).toBe(true);
    expect(srcFormPatch.validateFormPatchArgs({ patch: { name: 'Clinic' } })).toBeNull();
    expect(srcFormPatch.validateFormPatchArgs({ patch: [] })).toContain('non-array object');
    expect(srcFetchContext.isValidFetchContextTarget('conversation_summary')).toBe(true);
    expect(
      srcFetchContext.validateFetchContextArgs('conversation_summary', { maxChars: 1200 }),
    ).toBeNull();
    expect(srcFetchContext.validateFetchContextArgs('navigation_context', { extra: 1 })).toContain(
      'accepts no args',
    );

    const kind: LamActionKind = 'assistant_action';
    const contractKind: ContractsLamActionKind = kind;
    expect(srcActionKinds.isLamActionKind(contractKind)).toBe(true);

    const risk: LamRiskClass = 'commits_on_approve';
    const contractRisk: ContractsLamRiskClass = risk;
    expect(contracts.LAM_RISK_RANK[contractRisk]).toBe(2);
    expect(contracts.LAM_PRE_F3_WRITE_ACTIONS.has('record_awarded_grant')).toBe(true);
    expect(contracts.LAM_CONNECTOR_WRITE_ACTION_RE.test('record_gift_in_bloomerang')).toBe(true);

    for (const writeName of contracts.LAM_PRE_F3_CLIENT_WRITE_ACTIONS) {
      expect(srcRiskPolicy.expectedRiskForTaskAction('assistant_action', writeName)).toBe(
        'commits_on_approve',
      );
      expect(contracts.expectedPreF3RiskForTaskAction('assistant_action', writeName)).toBe(
        'commits_on_approve',
      );
    }
    for (const writeName of contracts.LAM_PRE_F3_EDGE_WRITE_ACTIONS) {
      expect(srcRiskPolicy.expectedRiskForTaskAction('assistant_action', writeName)).toBe(
        'commits_on_approve',
      );
    }
    const customResolver = contracts.createExpectedRiskResolver(['custom_post_f3_commit']);
    expect(customResolver('assistant_action', 'custom_post_f3_commit')).toBe('commits_on_approve');
    expect(customResolver('assistant_action', 'draft_loi')).toBe('draft');
    expect(srcRiskPolicy.riskIsAcceptable('draft', 'commits_on_approve')).toBe(false);
    expect(srcRiskPolicy.riskIsAcceptable('commits_on_approve', 'draft')).toBe(true);

    const step: TaskActionV1 = {
      taskActionVersion: srcTaskActionVersion.TASK_ACTION_SCHEMA_VERSION,
      stepIndex: 0,
      intent: 'Open grants workspace',
      actionKind: 'navigate',
      target: 'grants',
      args: {},
      risk: 'read_only',
    };
    const contractStep: ContractsTaskActionV1 = step;
    expect(contractStep.stepIndex).toBe(0);

    const role: GrantApprovalReviewerRole = 'executive';
    const contractRole: ContractsGrantApprovalReviewerRole = role;
    const decision: GrantApprovalDecision = 'approved';
    const contractDecision: ContractsGrantApprovalDecision = decision;
    const payload: GrantApprovalActionPayload = {
      applicationId: 'app-42',
      nonprofitId: 'np-42',
      reviewerRole: contractRole,
      decision: contractDecision,
      note: 'Cleared for submission',
    };
    const contractPayload: ContractsGrantApprovalActionPayload = payload;
    const draft: GrantApprovalDraftAction = { kind: 'grant_approval', payload: contractPayload };
    const contractDraft: ContractsGrantApprovalDraftAction = draft;
    expect(contractDraft.kind).toBe('grant_approval');
  });

  it('re-exports identical Phil envelope references, blocks, citations, and builders', () => {
    expect(srcPhilEnvelope.PHIL_ENVELOPE_VERSION).toBe(contracts.PHIL_ENVELOPE_VERSION);
    expect(srcPhilEnvelope.isPhilEnvelope).toBe(contracts.isPhilEnvelope);

    const mapping: PhilEnvelopeFieldMapping | undefined = contracts.ENVELOPE_FIELD_MAP[0];
    expect(mapping?.v3).toBe('version');

    const sourceClass: PhilSourceClass = 'verified_internal';
    const contractSourceClass: ContractsPhilSourceClass = sourceClass;
    const locator: PhilChunkLocator = { fileId: 'file-9', page: 3, sheet: 'Budget', cell: 'B12' };
    const contractLocator: ContractsPhilChunkLocator = locator;
    const citationKind: PhilCitationKind = 'ledger';
    const contractCitationKind: ContractsPhilCitationKind = citationKind;
    const ledgerTable: PhilLedgerTable = 'nonprofit_mission';
    const contractLedgerTable: ContractsPhilLedgerTable = ledgerTable;
    const clientCitation: PhilCitation = {
      kind: contractCitationKind,
      table: contractLedgerTable,
      rowId: 'mission-1',
      sourceClass: contractSourceClass,
    };
    const contractCitation: ContractsPhilCitation = clientCitation;
    const chunkCitation: PhilCitation = {
      kind: 'chunk',
      chunkId: 'chunk-7',
      score: 0.91,
      locator: contractLocator,
    };

    const cardField: PhilCardField = {
      key: 'amount',
      label: 'Amount',
      type: 'number',
      value: 25000,
      required: true,
    };
    const card: PhilCard = {
      id: 'card-grant-1',
      kind: 'form',
      title: 'Record Grant Award',
      fields: [cardField],
      citations: [contractCitation, chunkCitation],
    };
    const accent: PhilBlockAccent = 'grants';
    const blockKind: PhilBlockKind = 'metric';
    const proseBlock: PhilProseBlock = { kind: 'prose', markdown: 'Award confirmed.' };
    const metricBlock: PhilMetricBlock = {
      kind: blockKind,
      label: 'Awarded',
      value: '$25,000',
      accent,
    };
    const tableBlock: PhilTableBlock = {
      kind: 'table',
      columns: ['Funder', 'Amount'],
      rows: [['Community Foundation', '$25,000']],
      accent,
    };
    const calloutBlock: PhilCalloutBlock = {
      kind: 'callout',
      tone: 'info',
      body: 'Reporting due quarterly.',
    };
    const docBlock: PhilDocumentBlock = {
      kind: 'document',
      title: 'LOI Draft',
      format: 'markdown',
      body: '# Letter of Inquiry',
    };
    const surfaceBlock: PhilSurfaceBlock = {
      kind: 'surface',
      surface: { version: 1, nodes: [] },
    };
    const setupBlock: PhilSetupStepBlock = {
      kind: 'setup_step',
      stepKey: 'connect_accounting',
      ask: 'Connect QuickBooks',
      cost: 'credential',
      actionLabel: 'Connect QuickBooks',
    };
    const toolOption: PhilToolInventoryOption = { key: 'quickbooks', label: 'QuickBooks' };
    const inventoryBlock: PhilToolInventoryBlock = {
      kind: 'tool_inventory',
      stepKey: 'select_tools',
      ask: 'Which tools do you use?',
      options: [toolOption],
      actionLabel: 'Save tools',
    };
    const cardBlock: PhilCardBlock = { kind: 'card', card };
    const blockTone: PhilCalloutTone = 'block';
    const approver: PhilCalloutPerson = { name: 'Dana Lee', role: 'Finance director' };
    const handoffBlock: PhilCalloutBlock = {
      kind: 'callout',
      tone: blockTone,
      title: "Phil can't send refunds",
      body: 'Refunds are done by someone with approval rights.',
      who: [approver],
      where: 'in Stripe',
      reasonCode: 'refund_gift',
    };
    const activityItem: PhilActivityItem = {
      at: '2026-12-08T17:05:00Z',
      verb: 'edited',
      object: 'Hartwell application',
      by: 'phil',
      changes: [{ field: 'Request amount', before: '$40,000', after: '$45,000' }],
      record: { entityType: 'grant_application', entityId: 'app-1', sourceRowId: 'audit-9' },
    };
    const activityBlock: PhilActivityBlock = {
      kind: 'activity',
      person: { name: 'Maria Reyes', role: 'Grants manager' },
      span: { label: 'Since Monday' },
      items: [activityItem],
    };
    const blocks: PhilBlock[] = [
      proseBlock,
      metricBlock,
      tableBlock,
      calloutBlock,
      docBlock,
      surfaceBlock,
      setupBlock,
      inventoryBlock,
      cardBlock,
      handoffBlock,
      activityBlock,
    ];

    const claimFidelity: PhilMonetaryFidelity = {
      claimKey: 'award_total',
      statedValue: 25000,
      evidenceValue: 25000,
      delta: 0,
      normalizedError: 0,
      tolerance: 0.01,
      withinTolerance: true,
    };
    const valueFidelity: PhilValueFidelityVerdict = {
      enforced: true,
      resolved: true,
      ok: true,
      claims: [claimFidelity],
      divergentClaimKeys: [],
    };
    const verdict: PhilEvidenceVerdict = {
      enforced: true,
      ok: true,
      reason: null,
      factualClaimCount: 1,
      citedClaimCount: 1,
      valueFidelity,
    };
    const message: PhilMessage = {
      text: 'Award recorded.',
      reasoningSummary: 'Verified against grant row.',
      evidence: { citations: [clientCitation], verdict },
      blocks,
    };
    const skill: PhilSkillRef = {
      name: 'grants_assist',
      version: '1.0.0',
      approvalClass: 'read_only',
    };
    const clarifyOption: PhilClarifyOption = { label: 'FY 2026', description: 'Current year' };
    const question: PhilClarifyQuestion = {
      header: 'Fiscal Year',
      question: 'Which fiscal year should I inspect?',
      options: [clarifyOption],
    };
    const askFirstQuestion: PhilClarifyQuestion = {
      header: 'Date',
      question: 'When is the brunch?',
      options: [clarifyOption],
      recommended: 0,
      why: 'Your last two brunches were in February.',
      fieldKey: 'date',
    };
    const creationDraft: PhilCreationDraft = {
      capability: 'event-create',
      title: 'Donor brunch',
      fields: [
        {
          key: 'date',
          label: 'Date',
          value: 'Feb 20',
          state: 'suggested',
          source: 'Spring brunch 2025',
        },
        { key: 'place', label: 'Place', state: 'empty' },
      ],
    };
    const wsActionKind: PhilWorkspaceActionKind = 'open_file_upload';
    const wsAction: PhilWorkspaceAction = {
      kind: wsActionKind,
      label: 'Upload award letter',
      scope: 'grants',
    };
    const artifacts: PhilArtifacts = {
      taskActions: [],
      draftAction: null,
      cards: [card],
      questions: [question, askFirstQuestion],
      followUps: ['Show upcoming deadlines'],
      workspaceActions: [wsAction],
      creationDraft,
    };
    const verifyStats: PhilVerifyStats = {
      sentencesIn: 2,
      sentencesKept: 2,
      droppedUnresolved: 0,
      droppedUnstagedAction: 0,
      droppedForLength: 0,
      keptByBlockAttribution: 0,
      stripRatio: 0,
      droppedMarkers: [],
      rawAnswerSha256: 'abc123',
      rawAnswerChars: 42,
    };
    const recordConsulted: PhilRecordConsulted = { tool: 'list_awarded_grants', records: 3 };
    const handback: PhilHandback = { skill: 'grant_review', reason: 'No open drafts' };
    const subAgent: PhilSubAgent = {
      agent: 'phil_grants',
      label: 'Phil Grants',
      toolsCalled: ['list_awarded_grants'],
      recordsConsulted: [recordConsulted],
      stop: 'final',
    };
    const meta: PhilMeta = {
      runId: 'run-100',
      sessionId: 'sess-200',
      channel: 'web',
      modelId: 'phil-31b-drafter',
      provider: 'vllm',
      latencyMs: 95,
      verify: verifyStats,
      recordsConsulted: [recordConsulted],
      handback,
      subAgent,
    };

    const built: ContractsPhilEnvelope = contracts.buildCompletedEnvelope({
      skill,
      message,
      artifacts,
      meta,
    });
    const clientEnvelope: PhilEnvelope = built;
    const expectedStatus: PhilStatus = 'completed';
    expect(clientEnvelope.status).toBe(expectedStatus);
    expect(clientEnvelope.artifacts.creationDraft).toEqual(creationDraft);
    expect(clientEnvelope.message.blocks).toContain(activityBlock);

    // An old payload (no creationDraft, no new question fields) builds byte-for-byte as before.
    const legacy = contracts.buildCompletedEnvelope({
      skill,
      message: { ...message, blocks: [calloutBlock] },
      artifacts: { cards: [card], questions: [question] },
      meta,
    });
    expect(legacy.artifacts).toEqual({
      taskActions: [],
      draftAction: null,
      cards: [card],
      questions: [question],
    });
    expect('creationDraft' in legacy.artifacts).toBe(false);
    expect(srcPhilEnvelope.isPhilEnvelope(clientEnvelope)).toBe(true);
    expect(srcPhilEnvelope.isPhilEnvelope({ version: 'wrong' })).toBe(false);

    const terminal = contracts.buildTerminalEnvelope({
      status: 'abstained',
      text: 'No matching grant found.',
      meta,
    });
    expect(srcPhilEnvelope.isPhilEnvelope(terminal)).toBe(true);
    expect(terminal.message.evidence.verdict.ok).toBe(true);
  });
});
