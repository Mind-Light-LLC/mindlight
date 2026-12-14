export const TERMS_OF_SERVICE = `
# Terms of Service

**Last Updated: December 3, 2026**

Welcome to Mind Light ("Platform", "Service", "we", "us", "our"), operated by Mind Light, PBC, a Delaware public benefit corporation. By accessing or using mindlight.studio, our public Giving Map, or any Mind Light nonprofit workspace, you ("User", "you", "your") agree to these Terms of Service ("Terms"). If you do not agree, do not use the Platform.

---

## 1. Platform Nature, Workspace Scope & Section 230 Notice

Mind Light provides (a) a **public nonprofit discovery directory and Giving Map** built from open government filings and organization-published updates, and (b) a **governed cloud workspace** for nonprofit teams to manage grants, donors, finances, programs, documents, and AI-assisted workflows.

We operate as an interactive computer service under Section 230 of the Communications Decency Act (47 U.S.C. § 230) and as a software infrastructure provider, not a charity, fiduciary, fiscal sponsor, law firm, CPA firm, or investment advisor:
- We are not the publisher or speaker of information supplied by third-party nonprofits, public registries, or users
- Listing or verifying an organization does not constitute an endorsement, audit, or guarantee of legitimacy or tax-exempt standing
- Nonprofits remain solely responsible for their governance, filings, donor acknowledgments, funds, and program operations
- Visitors and donors engage with listed organizations at their own discretion and risk

---

## 2. Eligibility, Workspace Authority & Acceptable Use

To use Mind Light, you must be at least 18 years old (or the age of majority in your jurisdiction), have capacity to form a binding contract, and provide accurate registration details. If you claim a nonprofit profile or create or administer a workspace on behalf of an organization, you represent and warrant that you are authorized to bind that organization to these Terms.

Workspace administrators control team roles and permissions. Your organization is responsible for obtaining any legally required consents before uploading donor, volunteer, client, minor, or Homeless Management Information System (HMIS) records, and you may not scrape the Platform, probe or bypass row-level security or human approval gates, or use the Service for unlawful, deceptive, or abusive conduct.

---

## 3. Accuracy of Public Records & Workspace Data

Mind Light **does not guarantee** the accuracy, completeness, or currency of any public or workspace record:
- Public profiles combine IRS Business Master File records, IRS Form 990 filings (including via ProPublica Nonprofit Explorer), state charity and Secretary of State registrations, Federal Reserve (FRED) county economic indicators, geocoded coordinates, AI-synthesized summaries of public filings, and optional updates published by claimed organizations
- Public filings lag real-world changes, tax-exempt status under IRC § 501(c)(3) can be revoked by the IRS at any time, and geocoded map pins are approximate
- Users must conduct independent due diligence before donating to, volunteering with, or relying on any listed organization

---

## 4. Nonprofit Claiming & Free Verification

Claiming a nonprofit profile and completing organizational verification (via domain email, EIN validation, or supporting documentation) is free for every nonprofit. Paying for a workspace plan never buys verification badges, Giving Map placement, or search ranking. Verification confirms administrative control of a listing at the time of review; it is **not** a financial audit, compliance sign-off, or certification of active 501(c)(3) status.

---

## 5. AI Assistant (Phil), Standing Tasks, Voice & Outside Agents

Mind Light includes Phil, a workspace assistant grounded in your organization's records:
- **Grounded drafting and extraction:** Phil answers from workspace records with citations (or states when records are missing), extracts structured fields from uploaded PDFs, grant notices, check images, and receipt photos, and supports optional voice transcription as well as SMS and verified Apple iMessage threads
- **Standing tasks and human approval:** Teams may configure standing jobs at **Suggest** (drafts only), **Approve** (stages work and waits for sign-off), or **Auto** (runs bounded internal updates within workspace rules). Consequential actions, including grant submissions, outbound emails, public profile changes, and financial writes, require confirmation by a named human approver
- **No autonomous reliance:** AI outputs are probabilistic and may contain errors or omissions. Your team is solely responsible for reviewing and confirming every draft, calculation, compliance date, and extracted figure before acting on it, and AI output is never legal, tax, accounting, or regulatory advice
- **Outside agents via MCP:** Workspace owners and administrators may optionally issue scoped credentials for Mind Light's **Model Context Protocol** (**MCP**) server so external AI tools can read permitted workspace scopes and stage actions for human approval. Your organization is responsible for safeguarding issued MCP credentials and revoking them when no longer needed

---

## 6. Financial & Donation Disclaimers

**Mind Light is NOT** a bank, credit union, money transmitter, payment processor, registered investment advisor, broker-dealer, crowdfunding portal, or fiscal sponsor. Workspace finance views track cash, restricted funds, budgets, and grant spend for operational visibility and are not a certified general ledger, GAAP financial statement, or audit.

**Donation Rails:**
- **External nonprofit links:** Outbound "Donate" links redirect to third-party pages controlled by the nonprofit; Mind Light never touches those funds
- **Stripe Connect:** When a nonprofit connects its own Stripe account, donations are processed by Stripe and settled directly to the nonprofit's connected Stripe account with a 0% Mind Light platform fee. Mind Light never holds funds in transit
- **Every.org Donate Link:** When a donor gives through an Every.org link, the gift is received and processed by Every.org, a 501(c)(3) public charity, which issues the tax receipt and disburses grants under Every.org's terms
- **Cryptocurrency:** Any Bitcoin, Lightning Network, or digital-asset links or tools are provided strictly "as-is" at the user's sole risk

---

## 7. Subscriptions, Organization Usage Capacity, Billing, Refunds & Cancellations

**Plans and Organization Capacity:** Mind Light offers four flat organization tiers with no per-seat or per-task fees, detailed at [mindlight.studio/pricing](/pricing) and billed in advance through Stripe:
- **Mind Light Standard:** $0/month (free forever) for claiming a profile, core grant/donor/finance tracking, unlimited team members with role-based access, and starter monthly Phil usage capacity in Suggest mode
- **Mind Light Plus:** $50/month (or $500/year), including unlimited team members, Approve mode, Phil voice, and standard monthly organization usage capacity
- **Mind Light Pro:** $250/month (or $2,500/year), including unlimited team members, Auto mode, unlimited custom widgets and kits, and expanded monthly organization usage capacity
- **Enterprise:** Custom multi-entity, multi-chapter, or high-capacity agreements under an executed order form
- **Optional Usage Packs:** When a workspace reaches its monthly Phil usage limit, workspace records and tools remain fully accessible, and billing administrators may optionally purchase one-time organization usage top-up packs ($20, $50, or $100) or upgrade plans in Settings > Billing

Prices may change with at least 30 days' advance notice for the next billing cycle.

**Cancellation & 14-Day Refund Guarantee:** Cancel anytime in Settings > Billing (Stripe customer portal) or by emailing contact@mindlight.studio. Cancellation takes effect at the end of the current billing period, and your workspace moves to **Mind Light Standard** without deleting your records. First-time paid workspaces may request a full refund within 14 days of initial payment by emailing contact@mindlight.studio. After 14 days, current monthly periods are non-refundable, annual plans are reviewed in good faith for unused full months case by case, and billing errors or duplicate charges are always refunded in full within 5 to 10 business days. Donation and event-ticket refunds are governed by the receiving nonprofit or Every.org/Stripe.

---

## 8. Third-Party Integrations, Connectors & Webhooks (Including QuickBooks)

Mind Light offers optional connectors (accounting, banking via Plaid, payments via Stripe, Google Workspace, donor/CRM tools, HMIS CSV imports, and HMAC-signed outbound webhooks), including QuickBooks Online by Intuit Inc. By enabling an integration, you warrant that you have authority to connect the account and accept the provider's terms.

**QuickBooks-Specific Terms:**
- QuickBooks Online is a product of Intuit Inc. and is governed by Intuit's Terms of Service
- Mind Light is an independent application and is not affiliated with, endorsed by, or sponsored by Intuit Inc.; "QuickBooks" and the QuickBooks logo are trademarks of Intuit Inc.
- Connecting QuickBooks authorizes Mind Light to access accounting records via Intuit APIs using encrypted OAuth tokens (never storing your QuickBooks password), revocable anytime in Mind Light or QuickBooks settings

Mind Light is not responsible for third-party outages, API changes, or upstream data errors. Disconnecting stops future syncs; previously synced workspace records remain until your organization deletes them.

---

## 9. Intellectual Property & Workspace Ownership

Mind Light, PBC owns the Platform's software, visual design, trademarks, and documentation. Your nonprofit retains full ownership of all private workspace records, donor lists, grant drafts, financial entries, and files uploaded by your team. You grant Mind Light a limited, non-exclusive license to host, index, back up, and process workspace records solely to provide and secure the Service for your organization, and to display on the public Giving Map only the profile materials your team explicitly chooses to publish.

---

## 10. Disclaimers of Warranties & Limitation of Liability

**THE PLATFORM IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, OR NON-INFRINGEMENT.**

**TO THE MAXIMUM EXTENT PERMITTED BY LAW:** Mind Light, PBC and its officers, directors, employees, and agents shall not be liable for any indirect, incidental, special, consequential, or punitive damages, or for lost donations, missed grant deadlines, lost data, or third-party actions. Our aggregate liability for all claims shall not exceed the greater of **(a) $100 USD** or **(b) the subscription fees paid by your organization to Mind Light in the 12 months preceding the claim**.

---

## 11. Indemnification

You agree to defend, indemnify, and hold harmless Mind Light, PBC from any claims, liabilities, damages, and reasonable attorneys' fees arising out of your use of the Platform, content or records uploaded to your workspace, your public profile or fundraising activities, or your breach of these Terms or applicable law.

---

## 12. Dispute Resolution & Arbitration

Any dispute arising out of or relating to these Terms or the Platform shall be resolved by final, binding arbitration administered by JAMS in Los Angeles County, California under California law, except that either party may bring qualifying individual claims in small claims court. **Class Action Waiver:** Disputes must be brought solely in an individual capacity, and both parties waive any right to participate in a class, collective, or representative action.

---

## 13. Modifications, Governing Law & Contact

We may update these Terms by posting the revised date above and notifying users of material changes via email or in-product notice; continued use after the effective date constitutes acceptance. These Terms are governed by the laws of the State of California, without regard to conflict-of-law rules.

**Mind Light, PBC** | Los Angeles, California | Email: legal@mindlight.studio

*By using Mind Light, you acknowledge that you have read, understood, and agree to these Terms of Service.*
`;

// The Privacy Policy and SMS Program Terms live in their own modules; re-exported
// here so existing `@data/legalContent` imports keep working.
export { PRIVACY_POLICY } from './legal/privacyPolicy';
export { SMS_PROGRAM_TERMS } from './legal/smsProgram';

export const PLATFORM_DISCLAIMERS = `
# Platform Disclaimers

**Last Updated: November 11, 2026**

Please read these factual disclosures carefully before relying on public directory listings, Giving Map layers, Phil AI outputs, or workspace compliance and financial tools on mindlight.studio.

---

## 1. No Endorsement, Vetting, or Audit Guarantee

Listing, mapping, or verifying a nonprofit on Mind Light **does not constitute** an endorsement by Mind Light, PBC, a recommendation to donate or volunteer, a financial or governance audit, or a guarantee of current tax-exempt standing. Mind Light is discovery and operational software infrastructure, not a charity watchdog or fiscal sponsor. Always perform independent due diligence.

---

## 2. Public Data Sources, FRED Context & Supplementary Content

Public nonprofit profiles are assembled from open government and public-interest records, including the IRS Business Master File, IRS Form 990 series filings (including via ProPublica Nonprofit Explorer), state charity and Secretary of State filings, Federal Reserve Economic Data (**FRED**) county indicators, public organization websites, and AI-synthesized summaries of those public filings. Claimed organizations may also publish missions, program updates, events, and media that Mind Light does not independently audit. Public filings lag current operations; see our [Data Sources page](/our-data) for every source, cadence, and legal basis.

---

## 3. AI Assistant (Phil), Standing Tasks, OCR, Voice & MCP Agents

Phil drafts answers, grant narratives, donor notes, and summaries grounded in your workspace records, extracts fields from uploaded PDFs, grant letters, checks, and receipt photos, transcribes optional voice input, and runs standing tasks at **Suggest**, **Approve**, or **Auto**:
- AI language, OCR, and speech models can misread handwriting, scans, audio, numbers, or eligibility terms and can produce incomplete or inaccurate drafts
- Every consequential action (grant submissions, outbound emails, public profile updates, and financial entries) requires review and confirmation by a named human approver in your organization
- Optional **Model Context Protocol** (**MCP**) credentials enabled by an organization owner or administrator allow external AI clients to read permitted scopes and stage actions for human review under your organization's sole supervision

---

## 4. Grant Deadlines, Form 990 & Jurisdiction Rules (Including California AB 488)

Mind Light helps teams track grant applications, funder reporting obligations, restricted-fund balances, IRS **Form 990** readiness, California Attorney General Registry of Charitable Trusts (RRF-1) renewals, and **California AB 488** charitable fundraising platform rules:
- Deadline reminders, jurisdiction checklists, and readiness indicators are operational workflow aids only and **do not** verify filing completeness, good standing, or legal compliance
- Missing a funder deadline, state registration renewal, or federal filing remains the sole responsibility of the nonprofit and its officers

---

## 5. Tax Status, Donations, Stripe Connect & Every.org

- **IRS Status:** Displayed 501(c)(3) classifications come from periodic IRS bulk extracts. Exempt status can be suspended or revoked between updates; verify deductibility directly via IRS Tax Exempt Organization Search or a qualified tax advisor
- **External Links:** Outbound donation links go to third-party websites controlled by the nonprofit
- **Stripe Connect:** Gifts to nonprofits with connected Stripe accounts are processed by Stripe directly to the nonprofit's Stripe account with a 0% Mind Light fee; Mind Light never holds charitable funds
- **Every.org:** Gifts made via an **Every.org** Donate Link are received, receipted, and granted by Every.org (a 501(c)(3) public charity) subject to Every.org's terms and disbursement policies

---

## 6. Cloud Hosting, Data Isolation & Honest Security Posture

Mind Light hosts customer workspaces in United States cloud regions on **Amazon Web Services (AWS)** (CloudFront, S3, and Lambda) and **Supabase** (managed PostgreSQL, Auth, Storage, and Edge Functions):
- **Encryption and isolation:** Data is encrypted in transit over TLS 1.2+ and at rest with AES-256, isolated per organization by PostgreSQL Row-Level Security (RLS) policies and audited \`SECURITY DEFINER\` database functions
- **Team chat encryption:** Workspace team chat messages are stored encrypted using a key derived from the organization ID. Because that key is derived from a non-secret identifier rather than held exclusively on user devices, this is **not end-to-end encryption**; Mind Light can read stored team messages for support, safety, or lawful requests, and system notices or fallbacks may be stored in plain text
- **Audit posture:** Mind Light the company **does not hold SOC 2** certification and has not completed an independent third-party penetration test. Published SOC 2 reports belong to our underlying infrastructure providers (AWS, Supabase, and Stripe), not Mind Light's own application code

---

## 7. Geospatial & Map Accuracy

Giving Map pins, service-area polygons, and county overlays are geocoded approximations for general discovery only. Organizations may operate from PO boxes, confidential shelters, or updated addresses. Never rely on map coordinates for navigation or emergency services.

---

## 8. Programs, Events, Forms & Volunteers

Event listings, volunteer opportunities, RSVPs, hosted intake forms (\`/f/:formId\`), and imported HMIS CSV records are created and managed by the participating nonprofit. Mind Light does not screen volunteers, conduct background checks, verify safety conditions, or carry volunteer insurance; participation is at your own risk.

---

## 9. Third-Party Connectors, Webhooks & External Links

Connections to accounting, banking, payment, CRM, messaging, and webhook endpoints depend on third-party APIs outside Mind Light's control. Mind Light is not responsible for third-party downtime, sync delays, rate limits, or external privacy practices.

---

## 10. No Legal, Tax, Accounting, or Compliance Advice

Nothing on Mind Light, including Phil responses, grant drafts, financial cards, Form 990 or California AB 488 references, or help documentation, constitutes legal, tax, accounting, investment, human-resources, or regulatory compliance advice. Consult licensed professionals qualified in your jurisdiction.

---

## 11. Platform Availability, Data Accuracy & Assumption of Risk

**MIND LIGHT IS PROVIDED "AS IS" AND "AS AVAILABLE."** We do not warrant uninterrupted uptime, error-free data, or permanent preservation of records; keep exported archives of critical records via Workspace Settings. Report public listing errors to **support@mindlight.studio**.

---

## 12. Reporting Misuse & Contact Information

Report suspected impersonation, fraudulent fundraising, misrepresented tax status, or unlawful conduct to **report@mindlight.studio**. While we review reports in good faith, Mind Light is not a regulator or law-enforcement agency.

**Mind Light, PBC** | Los Angeles, California | Email: legal@mindlight.studio
`;
