/**
 * ED-readable security statements for /security.
 *
 * Every `body` is a claim. `evidence` names the file that currently backs it.
 * Do not add a sentence here unless you can open that path and point at the
 * object. See `.claude/rules/security-truth.md`.
 */

export type SecurityClaimId =
  | 'storage'
  | 'model-provider'
  | 'no-training'
  | 'quality-review'
  | 'human-approval'
  | 'phil-history'
  | 'rls'
  | 'definer-audit'
  | 'gaps';

export type SecurityClaim = {
  id: SecurityClaimId;
  title: string;
  body: string;
  evidence: readonly string[];
};

export const HERO_LEAD =
  'This page is the security copy an executive director can read without a call. If a sentence is not here, we do not claim it.';

export const SECURITY_CLAIMS: readonly SecurityClaim[] = [
  {
    id: 'storage',
    title: 'We store your data',
    body: 'Mind Light stores the records you put in your workspace: contacts, donations, grants, programs, files, and messages to Phil. Those records belong to your organization. You can download an archive of organization records from Settings. A signed-in user can start personal account deletion from Settings, then Security, or by emailing privacy@mindlight.studio. Submitting a request starts erasure and signs that browser out; we act on a verified request within 30 days, except where the law requires us to keep something.',
    evidence: [
      'src/data/legal/privacyPolicy.ts',
      'src/features/settings/report-standards/DataArchiveGroup.tsx',
      'src/features/settings/account/DeleteAccountSection.tsx',
    ],
  },
  {
    id: 'model-provider',
    title: 'What reaches a model provider',
    body: "Phil's chat, onboarding discovery, structured extraction, document and image reading, voice-memo transcription, and search embeddings all run on open-source models Mind Light hosts in its own Amazon Web Services account, so your prompt and the workspace records needed to answer it stay inside Mind Light's own AWS infrastructure rather than reaching a third-party model provider. A fail-closed network fence blocks outbound sockets to external AI model APIs. We do not send your full database, other organizations' records, card numbers, or bank credentials. Inference may send context to our self-hosted AWS model endpoint.",
    evidence: [
      'src/data/legal/privacyPolicy.ts',
      'src/data/legal/serviceProviders.ts',
      'infra/aws/sagemaker/philGemma/README.md',
      'supabase/functions/_shared/baaSubprocessorFence.ts',
      'supabase/functions/_shared/sovereignAiTransport.ts',
    ],
  },
  {
    id: 'no-training',
    title: 'We do not train on your workspace',
    body: "We do not train any model on your workspace. The models Phil runs on today are Google's openly published Gemma 4 31B model (adapted by Mind Light) and BAAI's open-source BGE-M3 embedding model, both hosted in Mind Light's own Amazon Web Services account.",
    evidence: ['src/data/legal/privacyPolicy.ts', 'infra/aws/sagemaker/philGemma/README.md'],
  },
  {
    id: 'quality-review',
    title: 'We score Phil answers, and you can stop it',
    body: "We store what your team asks Phil and what Phil answers, and we score a sample of those pairs on a model hosted in Mind Light's own Amazon Web Services account so we find where Phil is wrong without sending transcripts to an outside model provider. The score comes back; nothing about it changes a model. Mind Light staff also read some sampled conversations to check the scoring against human judgment. An administrator turns this off for the whole organization in Settings, then Team. The database enforces the opt-out for everything that reads conversations for review, and the script that turns people's corrections to Phil's answers into test cases reads only Mind Light's own test workspace.",
    evidence: [
      'supabase/migrations/20260903154835_phil_quality_review_optout.sql',
      'scripts/agents/evals/phil/qualityReviewReaders.test.mjs',
      'supabase/functions/phil-grader-worker/lib/judge.ts',
      'scripts/agents/evals/phil/corrections/mineCorrections.mjs',
      'src/features/team/internal/components/settings-subtab/PhilQualityReviewPanel.tsx',
      'src/data/legal/privacyPolicy.ts',
    ],
  },
  {
    id: 'human-approval',
    title: 'Writes wait for a named person',
    body: 'Phil stages a change and does not write it in the model loop. A person on your team approves it. The named approver is the signed-in user, taken from the session, not chosen by the model. Some draft artifacts, for example a grant draft, are saved as drafts during the turn. They do not submit or send on their own.',
    evidence: [
      'src/features/phil/runtime/stagedCommitAction.ts',
      'supabase/functions/phil/index.ts',
    ],
  },
  {
    id: 'phil-history',
    title: 'Your Phil history is yours to read',
    body: "Every question your team asks Phil is stored with its answer, word for word. We read those rows with a service key so we can grade how Phil answered. Until 2026-09-03 you could not read them at all, which meant we could see your conversations and you could not. The fix is a database policy that gives your owners and admins read access to your own organization's turns, and read only: no writing, no deleting, and nothing at all for anonymous callers. The policy and the screen that reads it are both linked below. It governs a workspace once that migration is applied to production, so read this as the mechanism we built and published, not as a statement about what your account did yesterday.",
    evidence: [
      'supabase/migrations/20260903154933_phil_turns_org_admin_read.sql',
      'src/features/settings/PhilTranscriptViewer.tsx',
    ],
  },
  {
    id: 'rls',
    title: 'Row-level security is per organization',
    body: 'PostgreSQL row-level security isolates workspace rows by organization. A signed-in user sees the rows their membership allows. Functions that run as SECURITY DEFINER bypass row-level security by design. We audit that surface separately rather than pretending it does not exist.',
    evidence: ['src/data/legal/privacyPolicy.ts', 'docs/engineering/SECURITY_DEFINER_RPC_AUDIT.md'],
  },
  {
    id: 'definer-audit',
    title: 'The 2026-07-25 definer audit',
    body: "On 2026-07-25 we audited SECURITY DEFINER functions against production. That written audit recorded 58 such functions reachable through the API, 27 of them also by anonymous callers. Those figures are that day's count from the published audit, not a live count on this page. A live remaining count needs a live query, which this page does not run.",
    evidence: ['docs/engineering/SECURITY_DEFINER_RPC_AUDIT.md'],
  },
  {
    id: 'gaps',
    title: 'What we do not have',
    body: 'Mind Light the company does not hold SOC 2 certification. We have not completed an independent penetration test. Supabase, Amazon Web Services, and Stripe publish their own reports for the infrastructure we run on. Those are theirs, not ours.',
    evidence: ['src/features/design-partner/designPartnerContent.ts'],
  },
];

/** Lowercase needles. Tests fail if any of these appear in collected public copy. */
export const FORBIDDEN_SECURITY_OVERCLAIMS: readonly string[] = [
  'bank-grade',
  'our soc 2 type ii',
  'nothing reaches the model provider',
  'we do not store your data',
  'soc 2 compliance roadmap',
  'our own soc 2 audit is on the roadmap',
  // Retracted 2026-11-10: Phil's chat runs on Mind Light's own Gemma model on AWS.
  // `legalContent.test.ts` also checks the legal documents against this list, so a
  // phrase joins it only once no legal document says it.
  'no model of its own',
];

export function collectClaimCopy(): string {
  return [HERO_LEAD, ...SECURITY_CLAIMS.flatMap((claim) => [claim.title, claim.body])].join('\n');
}
