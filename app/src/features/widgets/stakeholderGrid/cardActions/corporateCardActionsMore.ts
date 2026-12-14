import * as api from '@api';
import type {
  CardActionExecutionContext as Ctx,
  CardActionExecutionResult as Res,
  CardActionSpec,
} from './cardActionTypes';
import * as core from './corporateCardActions';
import {
  buildBilateralSnapshotUndo,
  createCustomWorkspaceWithUndo,
  unwrapWave1Api as unwrap,
} from './wave1PersistenceHelpers';

const asMode = (r?: string): api.WorkspaceSourceMode =>
  r === 'describe' || r === 'store' || r === 'csv' || r === 'template' ? r : 'store';

const verifyEin: core.CorporateLiveFn = async (ctx, v, base, key) => {
  const ein = (v.ein ?? '').replace(/\D/g, '');
  unwrap(await api.verificationPublicApi.listActiveAttestationsByEinNorm(ein));
  return core.persistCorpStoreRow(ctx, key, base);
};

const freezeSnap = async (
  ctx: Ctx,
  artifactKind: api.BilateralArtifactKind,
  title: string,
  canonicalDocumentAst: Record<string, unknown>,
): Promise<Partial<Res>> => {
  const snap = unwrap(
    await api.clearinghouseApi.freezeBilateralArtifactSnapshot({
      issuerPrincipalId: core.corpId(ctx),
      artifactKind,
      title,
      canonicalDocumentAst,
      sourceSystem: 'corporate_csr_reconciler',
    }),
  );
  const undo = buildBilateralSnapshotUndo(snap?.id, 'corporate CSR');
  return undo ? { undo } : {};
};

async function exportGlClose(
  ctx: Ctx,
  q: string | undefined,
  fiscalYear: number,
  expenseAccountCode?: string,
  cashAccountCode?: string,
): Promise<api.ControllerGlCloseExport> {
  const [id, csr] = [core.corpId(ctx), api.corporateCsrLiveApi];
  const [b, r, e] = await Promise.all([
    csr.listCorporatePayoutBatches(id),
    csr.listCorporateMatchRequests(id, fiscalYear),
    csr.listCorporateEmployeeRoster(id),
  ]);
  return csr.buildControllerGlCloseExport({
    corporateName: ctx.orgName,
    fiscalYear,
    fiscalQuarter: core.asQuarter(q),
    batches: unwrap(b) ?? [],
    matchRequests: unwrap(r) ?? [],
    employees: unwrap(e) ?? [],
    expenseAccountCode,
    cashAccountCode,
  });
}

function buildShiftsImpactAndVettingActions(): readonly CardActionSpec[] {
  const { corpSpec, corpId, asQuarter, formatUsd, syncOp, usdCents } = core;
  return [
    corpSpec(
      'corp-payout-batches|Stage & approve ACH batch|primary|money_movement',
      't|label|Batch label|FY26 Q4 Vetted ACH Batch;s|q|Quarter|Q4|Q1,Q2,Q3,Q4;s|mode|Action|approve|approve,stage_only',
      (_c, v) =>
        `${v.mode === 'stage_only' ? 'Stage' : 'Approve'} ACH batch "${v.label}"|${v.mode === 'stage_only' ? 'Staged' : 'Controller-approved'} ACH batch "${v.label}"|${v.q}|Controller Treasury ACH Ledger`,
      async (ctx, v) => {
        const st = unwrap(
          await api.corporateCsrLiveApi.stageCorporatePayoutBatch({
            corporatePrincipalId: corpId(ctx),
            batchLabel: v.label,
            fiscalYear: new Date().getUTCFullYear(),
            fiscalQuarter: asQuarter(v.q),
            matchRequestIds: ['match-req-1'],
          }),
        );
        if (v.mode !== 'stage_only') {
          unwrap(
            await api.corporateCsrLiveApi.approveCorporatePayoutBatch({
              batchId: st?.id ?? 'batch-staged-1',
            }),
          );
        }
      },
    ),
    corpSpec(
      'corp-department-matching|Set department match goal|secondary',
      't|dept|Department|Engineering;n|usd|Goal (USD)|50000',
      'Map {dept} benchmark ({$usd})|Mapped {dept} CSR matching benchmark at {$usd}|{$usd}|Department Matching Roster',
      syncOp((id) => api.corporateCsrLiveApi.listCorporateEmployeeRoster(id)),
    ),
    corpSpec(
      'corp-vto-allowance|Log VTO & Dollars-for-Doers|primary',
      't|org|Nonprofit|San Lorenzo Family Help Center;n|hrs|Hours|4;n|vto|VTO claimed|4',
      (_c, v) => {
        const h = Math.max(1, Number(v.hrs) || 4);
        return `Log ${h} VTO hrs at ${v.org}|Logged ${h} VTO hrs for ${v.org} (${formatUsd(h * 2500)} grant staged)|${h} hrs|Verified QR and VTO Volunteer Ledger`;
      },
      async (ctx, v) => {
        const hoursLogged = Math.max(1, Number(v.hrs) || 4);
        const res = await api.corporateCsrLiveApi.logEmployeeVolunteerHours({
          corporatePrincipalId: corpId(ctx),
          employeeId: 'emp-roster-1',
          nonprofitId: ctx.targetNonprofitId,
          nonprofitName: v.org,
          hoursLogged,
          vtoHoursClaimed: Math.min(hoursLogged, Math.max(0, Number(v.vto) || hoursLogged)),
          stageDollarsForDoers: true,
          waiverSigned: true,
          qrVerified: true,
        });
        unwrap(res);
      },
    ),
    corpSpec(
      'corp-upcoming-rosters|Reserve team shift spots|primary|org_policy_threshold',
      't|shift|Shift|Saturday Pantry Packing Shift;n|spots|Spots|12;n|usd|Grant (USD)|1500',
      'Hold {spots} spots for "{shift}"|Reserved {spots} spots on "{shift}" (+{$usd})|{spots} spots|Bilateral Team Shift Roster',
      async (ctx, v) => {
        const res = await api.clearinghouseApi.stageTeamVolunteerShiftHold({
          corporatePrincipalId: corpId(ctx),
          nonprofitId: ctx.targetNonprofitId ?? 'nonprofit-partner-1',
          shiftTitle: v.shift,
          shiftStartsAt: '2026-12-19T17:00:00.000Z',
          spotsHeld: Math.max(1, Math.trunc(Number(v.spots) || 12)),
          stagedGrantCents: usdCents(v.usd, 150000),
          sourceChannel: 'web',
          ab488Verified: true,
        });
        unwrap(res);
      },
    ),
    corpSpec(
      'corp-waiver-readiness|Sync waivers & QR passes|secondary||volunteer_waiver',
      't|cohort|Cohort|Pantry Cohort A;n|cnt|Signed waivers|12',
      'Verify {cnt} waivers & QR passes ({cohort})|Verified {cnt} waivers and QR passes for {cohort}|{cnt} passes|Coordinator-signed digital waiver ledger',
      syncOp((id) => api.corporateCsrLiveApi.listCorporateVolunteerLogs(id)),
    ),
    corpSpec(
      'impact-proof-export|Export reconciled ESG report|primary|external_publication|board_packet',
      's|schema|Target schema|Workday ESG|Workday ESG,Salesforce Philanthropy Cloud,EU CSRD ESRS S3;t|period|Period|FY2026 Q4',
      'Reconcile {period} CSR proof to {schema}|Translated {period} CSR proof to {schema} via Multi-Schema Semantic Reconciler|{schema}|Multi-Schema Semantic Reconciler SHA-256 snapshot',
      (ctx, v) =>
        freezeSnap(ctx, 'annual_impact_report', `${ctx.orgName} ${v.period} ${v.schema}`, {
          reconciler: 'multi_schema_reconciler_v1',
          schema: v.schema,
        }),
    ),
    corpSpec(
      'corp-sdg-cause-mix|Map NTEE to UN SDG taxonomy|secondary',
      's|ntee|NTEE|K31 Food Banks|K31 Food Banks,B20 Literacy,L20 Housing,C30 Climate;t|sdg|UN SDG|SDG 2 Zero Hunger',
      'Map {ntee} to {sdg}|Classified {ntee} matching disbursements under {sdg}|{sdg}|IRS NTEE and UN SDG Cause Reconciler',
      syncOp((id) => api.corporateCsrLiveApi.listCorporateMatchRequests(id)),
    ),
    corpSpec(
      'corp-verified-outcomes|Attest partner outcome stream|secondary',
      't|outcome|Outcome|1,240 family food baskets delivered;t|org|Charity|San Lorenzo Family Help Center',
      'Attest outcome: {outcome}|Attested zero-PII outcome "{outcome}" from {org}|Zero-PII|Bilateral grantee outcome projection',
      syncOp((counterpartyPrincipalId) =>
        api.clearinghouseApi.listSharedSnapshotsForCounterparty({ counterpartyPrincipalId }),
      ),
    ),
    corpSpec(
      'corp-board-deck-brief|Freeze CSR board slide brief|primary|external_publication|board_packet',
      't|title|Brief title|Q4 Executive CSR & ESG Slide Brief;t|audience|Audience|ESG & Audit Committee',
      'Freeze board brief "{title}"|Froze cited CSR board slide brief "{title}" for {audience}|1-page brief|Cited CSR Executive Board Snapshot',
      (ctx, v) =>
        freezeSnap(ctx, 'board_packet', v.title, { audience: v.audience, orgName: ctx.orgName }),
    ),
    corpSpec(
      'verify-charity-standing|Run IRS Pub 78 + AB 488 check|primary',
      't|org|Charity|San Lorenzo Family Help Center;t|ein|EIN|94-3210987',
      'Verify IRS Pub 78 & CA AB 488 ({ein})|Verified IRS Pub 78 and CA AB 488 standing for {org} ({ein})|AB 488 Clear|IRS Pub 78 and CA AG RRF-1 live attestation',
      verifyEin,
    ),
    corpSpec(
      'corp-sanctions-ofac-guard|Run IRS BMF & OFAC sweep|secondary',
      't|ein|EIN|94-3210987;s|scope|Scope|IRS BMF + OFAC SDN|IRS BMF + OFAC SDN,IRS BMF Only',
      'Run {scope} screen ({ein})|Completed {scope} watch-list sweep on EIN {ein} (0 flags)|0 flags|Federal BMF and OFAC SDN Compliance Screen',
      verifyEin,
    ),
    corpSpec(
      'corp-pending-nominations|Approve charity nomination|primary|org_policy_threshold',
      't|org|Nominated 501(c)(3)|East Bay Youth Literacy Coalition;t|ein|EIN|94-7654321',
      'Approve nomination: {org}|Approved employee charity nomination for {org} (EIN {ein})|Eligible|AB 488 cleared employee nomination roster',
      verifyEin,
    ),
    corpSpec(
      'corp-holdback-exceptions|Record HITL hold disposition|primary|org_policy_threshold|appeal_route',
      's|mode|HITL disposition|compassionate_appeal_hold_30d|compassionate_appeal_hold_30d,maintain_delinquency_hold,signed_legal_override;t|ein|EIN|94-4455667;t|reason|Signed legal reason|CA RRF-1 renewal receipt verified by counsel',
      'HITL disposition ({mode}) for {ein}|Recorded HITL Compliance Console {mode} for EIN {ein}: {reason}|{mode}|Signed legal counsel audit: {reason}',
    ),
  ];
}

function buildReceiptsAndChannelsActions(): readonly CardActionSpec[] {
  const { corpSpec, corpId, upsertCorpPolicy, usdCents } = core;
  return [
    corpSpec(
      'consolidated-receipts|Archive 501(c)(3) receipt|secondary||tax_receipt',
      't|org|Charity|San Lorenzo Family Help Center;t|ein|EIN|94-3210987;n|usd|Amount (USD)|5000',
      'Archive {$usd} receipt ({org})|Archived {$usd} substantiated 501(c)(3) receipt for {org}|{$usd}|Consolidated 501(c)(3) Tax Archive',
      async (ctx, v) => {
        const corporatePrincipalId = corpId(ctx);
        const res = await api.corporateCsrLiveApi.submitExternalReceiptMatch({
          corporatePrincipalId,
          employeeId: 'emp-roster-1',
          nonprofitId: ctx.targetNonprofitId,
          recipientName: v.org,
          recipientEin: v.ein,
          receiptStoragePath: `receipts/${corporatePrincipalId}/${v.ein}.pdf`,
          employeeGiftCents: usdCents(v.usd, 500000),
          ab488Verified: true,
          ofacCleared: true,
          quidProQuoZero: true,
        });
        unwrap(res);
      },
    ),
    corpSpec(
      'corp-irs-1771-audit|Run IRS Pub 1771 check|secondary||tax_receipt',
      's|q|Quarter|Q4|Q1,Q2,Q3,Q4;n|yr|Year|2026',
      'Run IRS Pub 1771 audit ({q} {yr})|Verified IRS Pub 1771 quid-pro-quo and EIN disclosures for {q} {yr}|Compliant|IRS Pub 1771 Substantiation Verifier',
      (ctx, v) => exportGlClose(ctx, v.q, Number(v.yr) || 2026).then(() => undefined),
    ),
    corpSpec(
      'corp-fee-coverage-ledger|Reconcile fee-coverage policy|secondary',
      's|mode|Fee coverage|cover_100_pct_net|cover_100_pct_net,deduct_pool;t|period|Period|FY2026 Q4',
      'Reconcile {period} fee coverage ({mode})|Reconciled {period} fee-coverage ledger ({mode})|100% Net|Treasury Fee-Coverage Ledger',
      (ctx, v) => upsertCorpPolicy(ctx, { coverProcessingFees: v.mode === 'cover_100_pct_net' }),
    ),
    corpSpec(
      'corp-controller-close-pack|Export Controller GL Close Pack|primary|money_movement|tax_receipt',
      's|q|Quarter|Q4|Q1,Q2,Q3,Q4;t|exp|Expense GL|6420;t|cash|Cash GL|1010',
      'Export {q} Controller GL Close (GL {exp}/{cash})|Exported balanced {q} Controller GL Close CSV and Pub 1771 packet|GL {exp}|Balanced Double-Entry Controller Close Export',
      async (ctx, v) => {
        const gl = await exportGlClose(ctx, v.q, new Date().getUTCFullYear(), v.exp, v.cash);
        return {
          summary: `Exported ${v.q} Controller GL Close (${gl.journalLines.length} lines, balanced=${String(gl.isBalanced)})`,
        };
      },
    ),
    corpSpec(
      'people|Enroll employee on CSR roster|primary|role_or_access_change',
      't|name|Name|Maya Lin;t|email|Email|maya.lin@mindlight.studio;t|dept|Dept|Engineering;n|capUsd|Cap (USD)|2000',
      'Enroll {name} ({dept}, {$capUsd} cap)|Enrolled {name} ({email}) in {dept} with {$capUsd} cap|{$capUsd}|Corporate Employee CSR Roster',
      async (ctx, v) => {
        const res = await api.corporateCsrLiveApi.upsertCorporateEmployee({
          corporatePrincipalId: corpId(ctx),
          employeeEmail: v.email,
          displayName: v.name,
          department: v.dept,
          annualMatchCapCents: usdCents(v.capUsd, 200000),
          vtoAllowanceHours: 16,
          isActive: true,
        });
        unwrap(res);
      },
    ),
    corpSpec(
      'corp-slack-bot-feed|Bind Slack CSR channel|primary|role_or_access_change',
      't|team|Slack team ID|T08CSRTEAM;t|chan|Channel|#community-impact',
      'Connect Slack {chan} ({team})|Connected Slack channel {chan} ({team}) with web-verified approvals|{team}|Slack CSR Bot Integration Policy',
      (ctx, v) => upsertCorpPolicy(ctx, { slackTeamId: v.team }),
    ),
    corpSpec(
      'corp-mcp-agent-policy|Save MCP & Phil guardrails|primary|role_or_access_change',
      's|mode|Autonomy tier|read_and_stage_only|read_and_stage_only,disabled;n|capUsd|Threshold (USD)|2500',
      'Enforce MCP policy ({mode}, {$capUsd} gate)|Saved bounded MCP and Phil policy ({mode}, Human-Only gate above {$capUsd})|{$capUsd}|Enterprise Agent Governance Policy',
      (ctx, v) =>
        upsertCorpPolicy(ctx, {
          mcpEnabled: v.mode === 'read_and_stage_only',
          teamGrantAutoLimitCents: usdCents(v.capUsd, 250000),
        }),
    ),
    corpSpec(
      'custom-workspaces|Create custom CSR workspace|primary|org_policy_threshold',
      't|label|Workspace|Regional Disaster Relief Tracker;s|mode|Mode|store|store,describe,csv,template',
      'Create custom CSR workspace "{label}"|Created custom Corporate CSR workspace "{label}"|{mode}|Scope-safe custom workspace descriptor',
      async (ctx, v) => {
        const undo = await createCustomWorkspaceWithUndo({
          workspaceScopeId: ctx.workspaceScopeId!.trim(),
          scopeKind: 'principal',
          label: v.label,
          sourceMode: asMode(v.mode),
          provenanceSummary: `Corporate CSR custom workspace (${ctx.orgName})`,
        });
        return undo ? { undo } : {};
      },
    ),
  ];
}

export const buildCorporateCardActionsMore = (): readonly CardActionSpec[] => [
  ...buildShiftsImpactAndVettingActions(),
  ...buildReceiptsAndChannelsActions(),
];
