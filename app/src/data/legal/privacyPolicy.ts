/**
 * Privacy Policy, structured the way a modern platform policy reads: plain
 * second person, one idea per section, no marketing language.
 *
 * The original product review was 2026-07-25. Erasure request behavior and
 * retention configuration were refreshed on 2026-09-29. Configuration is not
 * proof of successful processing. Specifically:
 *   - Settings > Account submits an erasure request. It signs the requesting
 *     browser out after acceptance, but does not immediately revoke all sessions.
 *     The account-erasure-drain cron is configured every 15 minutes. Section 7
 *     preserves the existing 30 day response commitment; it is not a runtime SLA.
 *   - Export is split, and Section 7 says so rather than picking one side.
 *     Settings really does download a "Complete Data Archive" of the ORG's
 *     records (`DataArchiveGroup` under Settings > Organization > Report
 *     standards; the Export & reports panel retired 2026-09-23), but that is
 *     not the same set as every
 *     piece of personal data we hold about a person, and the `org-data-export`
 *     Edge function that would produce the fuller archive has no caller in the
 *     app. Claiming self-serve portability outright would overstate it;
 *     claiming no self-serve export at all would understate it.
 *   - The weekly retention sweep in Section 6 is real (`run_scheduled_cleanup`,
 *     cron `weekly-data-cleanup`) and its windows come from `retention_policies`.
 *     On 2026-09-29, live metadata confirmed migration 20260903154859, an exact
 *     function-body hash match, active policy rows and the weekly cron schedule.
 *     That proves configuration, not a successful erasure or sweep. Temporary
 *     file policy rows have no consumer and must not be advertised as enforced.
 *   - The service-provider list in Section 5 is the set of hosts the code
 *     actually calls. Add a provider here in the same change that wires it up,
 *     and keep `SERVICE_PROVIDERS` (`serviceProviders.ts`, rendered on /trust)
 *     in step; `privacyPolicy.test.ts` checks the names Section 5 must carry.
 *   - The "Abuse detection at the model provider" paragraph in Section 4 was
 *     added 2026-09-03, in the SAME change that made it true, and it becomes
 *     visible to readers on the same deploy that puts the value on the wire.
 *     Before that change Mind Light sent the provider no end-user identifier of
 *     any kind. What it now sends is a SHA-256 digest of a domain-separated
 *     (nonprofit id, auth user id) pair, produced only by
 *     `supabase/functions/_shared/philEndUserPseudonym.ts`, carried in the
 *     request body's `metadata.user_id` and nowhere else. Only two paths derive
 *     it (`phil/lib/awareRunnerPort.ts`, `widget-compose/lib/live.ts`) and
 *     only the Anthropic transports send it, directly or through Bedrock; the
 *     OpenAI-compatible path Phil's chat uses today carries none, which is why
 *     the paragraph no longer says "each request" (2026-11-11). If that derivation
 *     ever changes to include an email, a name, or anything else a person would
 *     recognize as theirs, this paragraph stops being true and must change with
 *     it in the same commit.
 *
 * ADDED 2026-09-03: the "Quality review" paragraph in Section 4.
 * It is a disclosure of something that was ALREADY HAPPENING and had never been
 * written down anywhere a customer could read it. Every Phil turn is stored
 * verbatim in `public.phil_turns`, the hourly pg_cron job `phil-grader-worker`
 * posts a sample to a judge model, and the scripts under
 * `scripts/agents/evals/phil/` do the same, including one that builds a
 * worksheet for a human labeller. The old "Training" paragraph was true and, on
 * its own, misleading: a reader took "we do not train on your workspace" to mean
 * nothing else was done with it either.
 *
 * TENSE. The opt-out this paragraph promises is real, not aspirational, but it
 * needs migration `20260903154835_phil_quality_review_optout.sql` applied. Under
 * the land order (migrations first, then `main`) the database is ahead of this
 * copy by the time anyone reads it. If that copy ever ships without the
 * migration, this paragraph is false. The scorers are named since 2026-11-11:
 * the hourly grader defaults to Together AI (`phil-grader-worker/lib/judge.ts`)
 * and the hand-run online grader judges with Anthropic; both are in Section 5.
 *
 * ADDED 2026-09-27: text messaging paragraphs in Sections 1, 5 and 7, and the
 * program terms page at /sms (`smsProgram.ts`). US carriers approve an A2P
 * 10DLC campaign only when the privacy policy states that no mobile
 * information is shared with third parties for marketing and that opt-in
 * data is never shared; Twilio's review asked for the evidence on this date.
 * Both sentences are true of the code: `sms-gateway` writes the number to
 * `profiles.phone`, `program_field_channels` and `communication_suppression`
 * and nowhere else, and no marketing integration reads any of them.
 * `LEGAL_PRIVACY_VERSION` moved to 2026-09-27 in the same commit.
 *
 * UPDATED 2026-11-10: aligned Sections 1, 3, 5, and 10 with live US cloud
 * hosting (AWS CloudFront/S3/Lambda + Supabase), verified iMessage routing via
 * Photon (`/verify-phone`), Every.org Donate Link disclosures, HMIS CSV /
 * webhook / optional MCP external-agent scope, and plain-language disclosure
 * that team chat encryption uses an org-ID-derived key (not end-to-end
 * encryption) and Mind Light itself does not hold SOC 2 certification.
 * `LEGAL_PRIVACY_VERSION` moved to 2026-11-10 in the same commit.
 *
 * UPDATED 2026-11-11: Sections 4, 5 and 10 checked against the code on release.
 *   - Phil's chat has answered through Mind Light's own model since 2026-11-01:
 *     Google's open Gemma 4 with Mind Light's adapter on SageMaker in Mind
 *     Light's AWS account (`infra/aws/sagemaker/philGemma/README.md`). Which
 *     provider answers is configuration (`PHIL_PROVIDER`), so the copy says
 *     "currently". The old sentence sent every prompt "to a commercial model
 *     provider under an agreement that does not permit training"; no OpenRouter
 *     request sets a data-collection or zero-retention preference, so that
 *     assurance is gone and the routing is stated instead.
 *   - Section 5 now names Exa (OpenRouter web search, `engine: 'exa'`),
 *     Together AI (the hourly grader), xAI (live voice), Resend (sign-in email)
 *     and AWS's model hosting, and drops the retired host, which no code calls. Postmark
 *     (an unprovisioned fallback in `send-auth-email`), Supermemory (no caller)
 *     and GitHub (the nightly artifact holds only Mind Light's eval org since
 *     `mineCorrections.mjs` was fixed) are left off on purpose.
 *   - FOR COUNSEL, not settled here: (1) "By default, we do not train any model
 *     on your workspace" sits beside the training consent switch (#1031), and
 *     whether customer data trained the live adapter cannot be shown from the
 *     repo; (2) Section 5's "may not use it for their own purposes" is a
 *     contract claim this pass did not verify, and OpenRouter's routing is
 *     unrestricted; (3) until this ships, main's nightly still uploads every
 *     org's corrections to GitHub (14-day artifacts); (4) whether the change is
 *     material, which would mean bumping `COOKIE_CONSENT_VERSION` and notifying
 *     customers.
 *   `LEGAL_PRIVACY_VERSION` moved to 2026-11-11 in the same commit.
 *
 * NOTE FOR REVIEW: this is an accuracy pass by an engineer, not legal advice.
 * A lawyer should review before it ships, and `COOKIE_CONSENT_VERSION` in
 * `@lib/cookieConsent` should be bumped to re-prompt visitors if counsel agrees
 * the change is material.
 */
export const PRIVACY_POLICY = `
# Privacy Policy

This policy explains what personal data Mind Light, PBC ("Mind Light", "we") collects, why we collect it, and what you can do about it. It covers mindlight.studio and the Mind Light workspace.

If you use Mind Light as part of a nonprofit's team, your organization controls that workspace and its records. We handle those records on your organization's behalf.

---

## 1. Data you give us

**Account data.** Your name, email address, and password. Passwords are hashed by our authentication provider and we never see or store the plaintext.

**Organization data.** Your nonprofit's name, EIN, address, and public profile.

**Workspace content.** Everything you or your team puts into the product: donors and contacts, donations, grants and applications, programs, volunteers, events, financial records, team chat messages, uploaded documents and receipt photos, and notes. Some of this is personal data about other people, including donors, volunteers, or program participants (such as HMIS CSV imports). You decide what to put in, and your organization remains responsible for having the legal authority and consents to do so.

**Phone number.** If you verify a phone number in Settings or at [mindlight.studio/verify-phone](/verify-phone) (including to reach Phil over SMS or Apple iMessage), or a program lead enrolls you as a field worker, we store the number so we can verify it and exchange messages with you. The program's terms are at [mindlight.studio/sms](/sms).

**Messages to Phil.** What you type, text, upload, or say to our AI assistant, plus the workspace records it reads to answer you. Voice input is captured only after you turn it on.

**Support and sales correspondence.** What you send us by email or through a form.

## 2. Data we collect automatically

**Usage and device data.** Pages viewed, features used, browser and device type, and approximate location derived from your IP address. This is collected through PostHog. It stays off until you allow analytics cookies; before that, nothing about your visit is stored on your device or linked across sessions.

**Error and performance data.** When something breaks we collect the error, the page it happened on, and technical context, through Sentry.

**Server logs.** Standard request logs, kept for security and debugging.

**Cookies.** Essential cookies keep you signed in and are required for the product to work. Analytics and functional cookies are optional, off by default, and controlled from the cookie banner. See Section 9.

## 3. Data from services you connect

Mind Light connects to outside systems only when someone on your team chooses to connect one. When you do, we receive data from that service and it receives data from us. This includes accounting systems such as QuickBooks, bank connections through Plaid, payment activity through Stripe, Google Workspace, donor, grant, or CRM connectors you link, signed outbound webhooks you configure, and external AI clients an organization administrator explicitly authorizes via scoped Model Context Protocol (MCP) credentials.

Connecting a service is your decision and you can disconnect or revoke it at any time from your workspace. Disconnecting stops future syncing. Data already synced stays in your workspace until you ask us to delete it, and the other service keeps its own records under its own policy.

---

## 4. How we use personal data

We use personal data to:

- Run your workspace and the features you ask for
- Let Phil answer questions and draft work using your own records
- Authenticate you and keep accounts secure
- Process payments and manage your subscription
- Respond to support requests
- Detect abuse, fraud, and security problems
- Understand which features are used, so we know what to build
- Meet legal and accounting obligations

**What we do not do.** We do not sell personal data. We do not share it with advertisers. We do not run behavioral advertising or build profiles of you for anyone else's purposes.

**Training.** By default, we do not train any model on your workspace. Phil's chat, onboarding discovery, document and image reading, voice-memo transcription, search embeddings, and automated quality review all run on open-source models Mind Light operates itself and hosted in Mind Light's own Amazon Web Services account, so your prompt and the relevant records stay inside Mind Light's AWS infrastructure rather than going to third-party model APIs. Separately, workspace leadership can optionally turn on "Phil training consent" ("Let this workspace improve Phil") in Settings, then Team. That setting stays off unless leadership turns it on; when enabled, questions your team asks Phil and edits made to Phil's answers may be used to improve Phil after removing email addresses, phone numbers, payment IDs, and donor names, and turning it off stops future use and deletes the preference rows already collected for your organization.

**Abuse detection.** Legacy adapter code carries a one-way scrambled pseudonymous identifier when configured, while active requests to Mind Light's own AWS model endpoints carry no personal identifier. Other requests carry no such code.

**Quality review.** We store what you ask Phil and what it answers, and we score a sample of those question and answer pairs for accuracy and usefulness. This is how we find out where Phil is wrong. The scoring is done by a model hosted in Mind Light's own Amazon Web Services account, and what comes back is a score, not a change to any model. It is not training. Mind Light staff also read some sampled conversations directly, to check that the scoring agrees with human judgment. An administrator can turn all of this off for your whole organization in Settings, then Team, under "Phil quality review". Turning it off stops the review pass. It does not delete conversations already stored, and it does not change what Phil reads from your workspace in order to answer you in the first place, which is covered above.

---

## 5. When we disclose personal data

**Service providers.** We rely on other companies to run the product. They receive only what they need and may not use it for their own purposes:

- **Amazon Web Services (AWS)** for US cloud infrastructure, content delivery (CloudFront), object storage (S3), and serverless compute (Lambda), and for running all open-source AI models behind Phil's chat, document reading, voice-memo transcription, search embeddings, and quality scoring (Amazon SageMaker) in Mind Light's own account
- **Supabase** for the managed PostgreSQL database, authentication, file storage, and server functions in US regions
- **Google** for address suggestions as you type a place
- **Resend** for sign-in and account email
- **Stripe** for subscription billing and Stripe Connect direct nonprofit donations, and **Every.org** when a donor gives through an Every.org Donate Link
- **Plaid** for bank connections you authorize
- **Twilio** for SMS delivery and phone verification codes, and **Photon** for routing verified Apple iMessage conversations with Phil
- **PostHog** for optional product analytics, and **Sentry** for error reporting
- **Mapbox** for maps and geocoding

**Text message opt-in data.** No mobile information will be shared with third parties or affiliates for marketing or promotional purposes. Your text messaging opt-in data and consent are never shared with anyone. The full terms of the program are at [mindlight.studio/sms](/sms).

**Your organization.** Other members of your nonprofit's workspace can see the records in it, according to their role.

**Legal.** We may disclose data if the law requires it, in response to lawful requests, or to protect the rights, property, or safety of Mind Light, our users, or the public.

**Business transfers.** If Mind Light is acquired or merges, data may transfer as part of that transaction. We will tell you before your data becomes subject to a different policy.

---

## 6. Retention

**While your account is active,** we keep your workspace records so the product works.

**Automatic limits.** Some categories expire on their own. A weekly job is configured to delete analytics events and assistant conversations that have passed an active retention window for your plan. On the free plan the windows are 90 days for analytics events and 180 days for assistant conversations, with longer windows on other configured plans. Records without a matching active retention window are kept. Conversations that still support open work or retained assistant memories can remain beyond that window.

**Inactive accounts.** Accounts inactive for 24 months or more may be deleted after we give you notice.

**Aggregated data.** We may keep anonymized, aggregated statistics indefinitely. This data cannot identify you.

**Backups.** Deleted records can persist in encrypted backups for a short period before those backups roll over.

---

## 7. Your choices and rights

Depending on where you live you may have some or all of the rights below. To use any of them, write to privacy@mindlight.studio. We may need to verify who you are first. We do not charge for this and we will not treat you differently for asking.

**Access and portability.** You can download your organization's records yourself from Settings, as a structured archive of contacts, grants, programs, and configuration. For a complete copy of the personal data we hold about you, including anything that sits outside that archive, ask us and we will produce it and send it to you.

**Correction.** You can correct most workspace records yourself. For anything you cannot reach, ask us.

**Deletion.** You can request deletion of your account and its personal data from Settings, then Account, or by writing to privacy@mindlight.studio. The Settings flow signs you out after your request is accepted; this does not mean deletion has finished. We act on a verified request within 30 days, except where the law requires us to keep something, most often financial and donation records. Workspace records remain with the organization. If you own a workspace with no other eligible administrator, transfer ownership or delete the workspace before requesting account deletion.

**Objection and withdrawal.** You can object to certain processing and withdraw consent you previously gave, including analytics cookies and voice input.

**Text messages.** Reply STOP to any text from us and you will receive one confirmation and nothing further. Reply START to opt back in. See [Text messages](/sms) for the program terms.

If you are a member of a nonprofit's workspace and your request concerns records that organization controls, we will point you to the organization and help them respond.

---

## 8. US state privacy rights

**California.** Under the CCPA as amended, California residents may request to know the categories and specific pieces of personal information we collect, request deletion or correction, and opt out of the sale or sharing of personal information. We do not sell or share personal information as those terms are defined, and we do not use or disclose sensitive personal information beyond what is needed to provide the service. You may use an authorized agent. We do not discriminate against you for exercising these rights.

**Other states.** Residents of states with comprehensive privacy laws, including Colorado, Connecticut, Virginia, Texas, Oregon, and others, have comparable rights of access, correction, deletion, and portability, and may appeal a decision we make. To appeal, reply to our response or write to privacy@mindlight.studio.

## 9. Cookies and tracking

Essential cookies keep you signed in and remember your privacy choices. They cannot be turned off without breaking the product.

Analytics and functional cookies are optional and off until you allow them. You can change your choice at any time from the cookie banner. We do not respond to browser Do Not Track signals, because there is no common standard for them, but we do honor Global Privacy Control signals as an opt out where the law requires it.

## 10. Security

We protect data with encryption in transit over TLS 1.2+, AES-256 encryption at rest in US cloud regions, PostgreSQL row-level security so one organization cannot read another's records, hashed passwords, and automated security checks in our development pipeline. Workspace team chat messages are stored encrypted using a key derived from the organization ID; this is not end-to-end encryption, so Mind Light can read stored team messages for support, safety, or legal obligations, and system notices may be stored as plain text. Mind Light the company does not hold its own SOC 2 certification or completed independent penetration test; infrastructure SOC 2 reports belong to AWS, Supabase, and Stripe.

No system is completely secure and we do not claim otherwise. If a breach affects your personal data, we will notify you as the law requires.

## 11. Children

Mind Light is a tool for nonprofit staff and is not directed to children. We do not knowingly collect personal data from anyone under 13. If you believe a child has given us personal data, write to privacy@mindlight.studio and we will delete it.

Nonprofits serving youth sometimes store records about minors in their workspace. That data belongs to the organization, which is responsible for the consents behind it.

## 12. International users

Mind Light is operated in the United States and our infrastructure runs in US regions. If you use the product from outside the United States, your data is transferred to and processed in the United States, where privacy law may differ from your own.

## 13. Changes to this policy

If we change this policy we will update the date below, and for material changes we will give you notice in the product or by email before the change takes effect.

## 14. Contact us

Write to privacy@mindlight.studio with any question about this policy or about your data.

Mind Light, PBC
mindlight.studio
`;
