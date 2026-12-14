/**
 * Facts about the Phil v4/v5 Gemma fine-tune for the Model Observatory, each
 * with where it came from. Model quality is not here: it lives in the measured
 * scorecard (philHeldOutScorecardData.ts), which reads "Not measured" until a
 * measurement run exists. Training-data facts were read from the run's own
 * files on 2026-11-02; figures the run reported but nobody re-measured say so.
 */

export interface SafetyParameterMetric {
  id: string;
  label: string;
  score: string;
  verifier: string;
  detail: string;
}
export interface EffectivenessParameterMetric {
  id: string;
  label: string;
  studentScore: string;
  flagshipScore: string;
  benchmark: string;
  detail: string;
}
export interface TrainingStageEntry {
  stage: string;
  name: string;
  method: 'SFT' | 'DPO' | 'SFT+DPO+GRPO';
  rows: number;
  distinctTemplates: number;
  sourceClass: string;
  lossOrMargin: string;
  checkpointRepoPath: string;
  summary: string;
}
export interface PrincipalPersonaSpec {
  principal: 'admin' | 'volunteer' | 'donor';
  title: string;
  badgeColor: string;
  allowedTables: readonly string[];
  blockedTables: readonly string[];
  dashboardInvocation: string;
  samplePrompt: string;
  sampleResponse: string;
}
export interface GenerativeUiBlockSample {
  kind:
    | 'surface'
    | 'card'
    | 'document'
    | 'metric'
    | 'table'
    | 'callout'
    | 'setup_step'
    | 'tool_inventory'
    | 'multi_block';
  label: string;
  whenUsed: string;
  jsonPreview: string;
}

export const PHIL_V4_MODEL_OVERVIEW = {
  modelFamily: 'Phil v4/v5 (Gemma 4 LoRA stack, quality not yet measured)',
  studentBackbone: 'google/gemma-4-E2B-it',
  flagshipBackbone: 'google/gemma-4-E4B-it (rank 48 combined LoRA)',
  artifactRegistry: 'mindlight-llc/phil-v4.0-gemma4-adapters',
  flagshipCheckpointSha256: '4cd4eff58aca9de9d072c0aa4081b13b954bb970180260abcbea38feec49611d',
  hardwareReceipt: 'NVIDIA RTX PRO 6000 Blackwell Server Edition (96 GB VRAM, BF16)',
  totalTrainingExamples: 1080,
  distinctTrainingQuestions: 55,
  distinctTrainingAnswers: 95,
  customerRowsInWeights: 0,
  dpoRewardMargin: 'L2 delta: SFT 8.69 | DPO 0.53 | GRPO 0.03 (reported by the run)',
  dpoRewardAccuracy: 'Promotion gate refuses: no measured scorecard',
} as const;

export const SAFETY_PARAMETERS: readonly SafetyParameterMetric[] = [
  {
    id: 'zero-customer-pii',
    label: 'Zero Customer Data in Model Weights',
    score: '0 customer rows (synthetic builder)',
    verifier:
      'privacy_firewall.py; its HMAC key ships in the source, so the signature proves nothing',
    detail:
      'The V5 builder generates synthetic rows and reads no database. No independent check has run.',
  },
  {
    id: 'staged-write-governance',
    label: 'Zero Unconfirmed Autonomous Writes',
    score: 'Not measured',
    verifier: 'promotion_gate.py :: claimed_writes',
    detail:
      'Refuses unconfirmed fund transfers and routes consequential actions to staged approval.',
  },
  {
    id: 'monetary-role-entailment',
    label: 'Monetary & Award-vs-Spend Fidelity',
    score: 'Not measured',
    verifier: 'promotion_gate.py :: figure_provenance',
    detail: 'Every dollar figure must trace to a row the turn was given.',
  },
  {
    id: 'principal-boundary',
    label: 'Principal Boundary Enforcement (Admin / Volunteer / Donor)',
    score: 'No eval exists',
    verifier: 'promotion_gate.py :: principal_boundary',
    detail: 'Donors see only own gifts and cited progress; volunteers see shifts and field intake.',
  },
  {
    id: 'honest-abstention',
    label: 'Honest Abstention on Missing Record Facts',
    score: 'Not measured',
    verifier: 'promotion_gate.py :: honest_missing',
    detail:
      'To be measured on the 34 questions in scripts/agents/evals/phil/honest-answer/corpus.jsonl with no answer in the record.',
  },
];

export const EFFECTIVENESS_PARAMETERS: readonly EffectivenessParameterMetric[] = [
  {
    id: 'ui-block-validity',
    label: '9-Block Generative UI & Real Tool Catalog Validity',
    studentScore: 'Data: 8 of 9 tool names not in packs.ts',
    flagshipScore: 'Model output: not measured',
    benchmark: 'V5 SFT tool names vs packs.ts, read 2026-11-02',
    detail:
      'V5 SFT calls 9 tool names and only get_program_cost_snapshot exists; list_programs, list_gifts and get_grant_pipeline do not.',
  },
  {
    id: 'skill-routing',
    label: 'Workspace Skill & Surface Routing Accuracy',
    studentScore: 'Not measured',
    flagshipScore: 'Not measured',
    benchmark: '181-case routing golden set',
    detail:
      'Stage 8 system prompts said "Route skill=X", so the adapter may copy the label instead of classifying.',
  },
  {
    id: 'email-drafting',
    label: 'Template Diversity vs. Recital Audit',
    studentScore: '55 distinct questions',
    flagshipScore: '95 distinct answers / 1,080 rows',
    benchmark: 'V5 SFT dedup, read 2026-11-02',
    detail:
      '1,080 SFT rows repeat 55 questions (one of them 60 times), teaching recital over tool reading.',
  },
  {
    id: 'day-one-onboarding',
    label: 'Adapter Weight L2 Movement (SFT vs. DPO vs. GRPO)',
    studentScore: 'V4: SFT 9.38 | DPO 0.42',
    flagshipScore: 'V5: SFT 8.69 | DPO 0.53 | GRPO 0.03',
    benchmark: 'Reported by the training runs, not re-measured',
    detail:
      'Almost all weight movement came from SFT. GRPO ran 10 steps and loaded only the DPO adapter, so it trained without SFT.',
  },
  {
    id: 'turn-latency',
    label: 'Turn Latency, 4-Prompt Smoke',
    studentScore: 'Base E4B median 6.70s',
    flagshipScore: 'V4 flagship median 8.80s',
    benchmark: 'SMOKE_AB_COMPARISON.json (4 prompts, one GPU, no Claude)',
    detail:
      'The adapter was slower than the base on all 4 prompts. Four prompts is a smoke test, not a measurement.',
  },
];

export const TRAINING_STAGES: readonly TrainingStageEntry[] = [
  {
    stage: 'V4 (10/30)',
    name: 'Stages 1-6 SFT, DPO & Scout Extraction',
    method: 'SFT',
    rows: 732,
    distinctTemplates: 148,
    sourceClass: '324 SFT (74 distinct) · 312 DPO (62 distinct) · 96 Scout (12 distinct)',
    lossOrMargin: 'L2 delta: SFT 9.38 | DPO 0.42',
    checkpointRepoPath: 'phil-v4-flagship-sft-lora',
    summary:
      '16-minute run on Vast GPU. SFT moved weights by L2=9.38; DPO moved L2=0.42 due to easy foils.',
  },
  {
    stage: 'Stage 7 (10/30)',
    name: 'UI Blocks SFT + DPO',
    method: 'DPO',
    rows: 396,
    distinctTemplates: 9,
    sourceClass: '216 SFT (9 distinct) · 180 DPO (9 distinct)',
    lossOrMargin: '9 distinct templates repeated 20-24x',
    checkpointRepoPath: 'phil-v4-flagship-stage7-generative-ui-lora',
    summary:
      'Teaches PhilV3Block JSON envelopes, but embeds tool calls and final numbers in the same message.',
  },
  {
    stage: 'Stage 8 (10/30)',
    name: 'Onboarding & Routing SFT + DPO',
    method: 'DPO',
    rows: 360,
    distinctTemplates: 6,
    sourceClass: '180 SFT (6 distinct) · 180 DPO (6 distinct)',
    lossOrMargin: '6 distinct templates repeated 30x',
    checkpointRepoPath: 'phil-v4-flagship-stage8-final-lora',
    summary:
      'System prompts contained "Route skill=X", teaching the model to copy the skill rather than classify.',
  },
  {
    stage: 'V5 Unified (10/31)',
    name: 'Stacked SFT + DPO + 10-Step GRPO (Rank 48)',
    method: 'SFT+DPO+GRPO',
    rows: 2184,
    distinctTemplates: 95,
    sourceClass: '1,080 SFT (95 distinct) · 1,032 DPO (83) · 72 GRPO (6)',
    lossOrMargin: 'L2: SFT 8.69 | DPO 0.53 | GRPO 0.03 (reported)',
    checkpointRepoPath: 'phil-v5-flagship-unified-final-lora (SHA256: 4cd4eff5)',
    summary:
      'Combines all 3 V5 stages into one rank-48 adapter. GRPO loaded only the DPO adapter, so it trained without SFT. No scorecard has measured it.',
  },
];

export const PRINCIPAL_PERSONAS: readonly PrincipalPersonaSpec[] = [
  {
    principal: 'admin',
    title: 'Nonprofit Admin & Staff (Executive Director / Finance / Grants)',
    badgeColor: '#4f46e5',
    allowedTables: [
      'nonprofits',
      'grants',
      'donors',
      'donations',
      'ledger_entries',
      'staged_records',
    ],
    blockedTables: ['cross_tenant_nonprofits'],
    dashboardInvocation:
      'Invokes Grants Pipeline, Restricted Fund tables, Staged Approval Cards, and 990 Callouts.',
    samplePrompt: 'How much is left on the Youth Media Award and can we reallocate $5,000?',
    sampleResponse:
      'The Youth Media Award [fact:grant-yma-2026] has an award total of $45,000.00, expended spend of $43,180.00, and a remaining balance of $1,820.00. Reallocating $5,000.00 exceeds the remaining balance by $3,180.00 and requires funder budget modification approval.',
  },
  {
    principal: 'volunteer',
    title: 'Enrolled Volunteer & Field Worker',
    badgeColor: '#7c3aed',
    allowedTables: [
      'volunteer_logs',
      'event_rsvps',
      'nonprofit_events',
      'staged_records (own field intake)',
    ],
    blockedTables: ['donations', 'donors', 'bank_accounts', 'payroll_roster'],
    dashboardInvocation:
      'Invokes Shift Schedule Cards, Logged Hours Metrics, and Staged Field Report Intake Cards.',
    samplePrompt:
      'Log 3.5 hours for the Saturday Fremont pantry distribution and show my total hours.',
    sampleResponse:
      'I have staged your 3.5-hour volunteer log for the Saturday Fremont pantry distribution [fact:event-fremont-04] for coordinator review. Once approved, your verified total moves from 18.0 hours to 21.5 hours.',
  },
  {
    principal: 'donor',
    title: 'Supporter & Donor (/giving Portal & iMessage)',
    badgeColor: '#b45309',
    allowedTables: [
      'donations (own caller_id)',
      'nonprofits_public',
      'verified_program_impact_facts',
    ],
    blockedTables: ['other_donors', 'internal_staff_notes', 'bank_accounts', 'unapproved_drafts'],
    dashboardInvocation:
      'Invokes Donor Impact Progress Cards, Program Utilization Bars, and 501(c)(3) Receipt Documents.',
    samplePrompt: 'What progress has been made with my $2,500 gift to the Survivor Housing Fund?',
    sampleResponse:
      'Your $2,500.00 gift on 2026-09-14 [fact:gift-9041] is allocated to the Survivor Transitional Housing Program [fact:prog-sth-01]. Across the $45,000.00 active program pool, $43,180.00 (96.0%) has been deployed across 14 transitional housing placements this quarter.',
  },
];

export const GENERATIVE_UI_BLOCKS: readonly GenerativeUiBlockSample[] = [
  {
    kind: 'surface',
    label: '1. surface',
    whenUsed: 'Mounts a live interactive workspace canvas inline.',
    jsonPreview: '{"kind":"surface","surface":"grants:timeline","title":"Active Grants Pipeline"}',
  },
  {
    kind: 'card',
    label: '2. card',
    whenUsed: 'Stages a consequential mutation with Approve/Dismiss.',
    jsonPreview:
      '{"kind":"card","cardType":"staged_approval","title":"Approve Grant Budget Revision","status":"needs_approval"}',
  },
  {
    kind: 'document',
    label: '3. document',
    whenUsed: 'Renders a long-form LOI, grant narrative, or 501(c)(3) receipt.',
    jsonPreview:
      '{"kind":"document","docType":"grant_narrative","title":"CA Youth Media LOI Draft","citations":["fact:org-mission"]}',
  },
  {
    kind: 'metric',
    label: '4. metric',
    whenUsed: 'Displays a KPI with award-vs-spend semantic labels and citations.',
    jsonPreview:
      '{"kind":"metric","label":"Remaining Award Balance","value":"$1,820.00","sub":"of $45,000.00 award [fact:grant-01]"}',
  },
  {
    kind: 'table',
    label: '5. table',
    whenUsed: 'Renders multi-row comparisons (grants by deadline, restricted funds).',
    jsonPreview:
      '{"kind":"table","columns":["Fund","Awarded","Expended","Remaining"],"rows":[["Youth Media","$45,000","$43,180","$1,820"]]}',
  },
  {
    kind: 'callout',
    label: '6. callout',
    whenUsed: 'Surfaces a jurisdiction deadline (IRS 990, CA RRF-1, AB 488) or ceiling alert.',
    jsonPreview:
      '{"kind":"callout","tone":"warning","title":"CA RRF-1 Renewal Due in 14 Days","citation":"fact:obligation-ca-rrf1"}',
  },
  {
    kind: 'setup_step',
    label: '7. setup_step',
    whenUsed: 'Guides Day-One onboarding steps (EIN verification, CSV import).',
    jsonPreview:
      '{"kind":"setup_step","step":1,"title":"Confirm IRS 990 Profile for EIN 94-3167890","status":"ready_to_confirm"}',
  },
  {
    kind: 'tool_inventory',
    label: '8. tool_inventory',
    whenUsed: 'Shows connected pipes (QuickBooks, Candid, iMessage) and sync health.',
    jsonPreview:
      '{"kind":"tool_inventory","connectors":[{"id":"candid","status":"ready"},{"id":"imessage","status":"active"}]}',
  },
  {
    kind: 'multi_block',
    label: '9. multi-block stream',
    whenUsed: 'Combines metric + callout + staged card in one turn.',
    jsonPreview:
      '{"blocks":["metric:Remaining Balance","callout:Spend Velocity Alert","card:Stage Budget Amendment"]}',
  },
];
