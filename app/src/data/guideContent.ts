import { philAiSection } from './guideContent/philAiSection';

/**
 * Guide content, keyed by section name (keys must match Guide/constants.ts
 * `sections`). Reshaped around how the application is actually used: the
 * workspace tab by tab, what to put into each one, and the world-model thesis
 * underneath (every tab writes into one organizational record that Phil reads
 * at task time). House rules: no "CRM" in copy, honest pre-launch framing,
 * provider-neutral AI language.
 */
export const guideContent = {
    'What is Mind Light?': {
        title: 'What is Mind Light?',
        subtitle: 'One Workspace, One Organizational Record',
        description: `Mind Light is one workspace for the work a nonprofit already does: grants, donors, programs, and the proof that ties them together. Underneath every tab sits a single organizational record, the world model, built from what your team enters and from public IRS filings. Phil, the AI teammate inside the workspace, reads that record at the moment of a task, so a grant draft cites your actual outcomes and a board answer traces back to a real entry.\n\nWe are starting deliberately narrow. We begin with grant tracking with PDF-first intake, donor management, and program-to-grant funding links. Deep accounting is deferred on purpose: your audited system of record stays where it is, and nothing asks you to migrate a ledger.\n\nWe charge 0% platform fees on donations. Stripe processing (~2.9% + 30¢) is passed through at cost. Revenue comes from the Plus tier.`,
        metadata: {
            data: 'EIN-keyed record for every US nonprofit',
            security: 'SOC 2 infrastructure (Supabase)',
            ai: 'Phil, grounded in your record',
            fees: '0% Platform Fees'
        },
        keyPoints: [
            'Grants, donors, programs, and funding links in one workspace, sharing one record.',
            'Phil drafts grants and reports from your data, with claims traceable to their source.',
            '0% platform fees on donations. Stripe processing at cost.',
            'Profiles auto-populated from IRS filings and public records.',
            'We do not sell your data or train any model on your workspace.'
        ],
        interactiveSteps: [
            {
                title: 'Create your workspace',
                desc: 'Sign in, find or add your organization, and open your team workspace. Public data pre-fills the heavy fields so you are not starting from a blank form.',
                icon: 'FaSearch'
            },
            {
                title: 'Bring your data',
                desc: 'Upload grant documents, import your donor spreadsheet, and describe your programs. Every record you add makes the world model, and everything built on it, sharper.',
                icon: 'FaCog'
            },
            {
                title: 'Work with Phil',
                desc: 'Ask for a grant draft, a donor thank-you, or an answer about your own organization. Phil works from your record and stops for your approval before anything leaves.',
                icon: 'FaRocket'
            },
            {
                title: 'Verify to go public',
                desc: 'Verification is free: confirm your identity and your organization against IRS records. It unlocks your public profile and, as giving rolls out, donations.',
                icon: 'FaCheckCircle'
            }
        ]
    },
    'The Workspace': {
        title: 'The Workspace',
        subtitle: 'Tab by Tab: What Lives Where, and What to Provide',
        description: 'The workspace is organized into tabs, and every tab writes into the same underlying record. That is the design: there is no export step between your grants and your programs, no copy-paste between your donor list and your thank-yous. The more complete each tab, the sharper everything built on top becomes, because Phil reads this record at the moment of a task and cites it.\n\nThe practical rule for every tab is the same: give it what you already have, in whatever shape it is in. A messy spreadsheet, a forwarded email, a PDF with coffee stains scanned in. Structure is our job, not yours.\n\nBelow is each tab, what it holds, and what is most valuable to put into it.',
        metadata: {
            tabs: 'Grants · Donors · Programs · Library · Team · Settings',
            data: 'One shared record behind every tab',
            ai: 'Phil reads the record at task time',
            access: 'Role-Based, Rooted at Your ED'
        },
        keyPoints: [
            'Every tab writes into one organizational record. Nothing is siloed by design.',
            'Grant tracking with PDF-first intake and multi-channel requirement capture.',
            'Donor records with repeat status, funnel stages, and reviewed thank-yous.',
            'Program-to-grant funding links with restriction labels: linkage, not a ledger.',
            'The Library holds your files; what lives there is citable by Phil.'
        ],
        subSections: [
            {
                id: 'grants',
                title: 'Grants',
                desc: 'The grant tracker turns documents into a working timeline. Upload a NOFO or award letter and the dates, deadlines, and requirements are extracted into a structured pipeline, from research through post-award reporting.\n\nWhat to provide: every grant document you have, in any shape. Requirements do not all live in the PDF; some arrive by email or by phone. Forward the emails and enter the phoned-in obligations manually, so restricted requirements never live only in someone’s memory.',
                icon: 'FaFileAlt',
                isTutorial: true,
                tutorialSteps: [
                    {
                        title: 'Upload the documents',
                        desc: 'Drop in the NOFO, RFP, or award letter. Extraction builds the timeline: deadlines, deliverables, and restrictions.',
                        icon: 'FaFileAlt'
                    },
                    {
                        title: 'Capture the rest',
                        desc: 'Forward requirement emails into the tracker and add anything delivered by phone as a manual entry. One tracker, every channel.',
                        icon: 'FaLayerGroup'
                    },
                    {
                        title: 'Store boilerplate once',
                        desc: 'EIN, mission, leadership bios, budget summaries: saved once, reused in every application.',
                        icon: 'FaShieldAlt'
                    },
                    {
                        title: 'Draft with Phil',
                        desc: 'Phil drafts sections from your programs and outcomes, with each claim traceable to the record behind it. You review and edit everything.',
                        icon: 'FaCode'
                    },
                    {
                        title: 'Track the award',
                        desc: 'Post-award reporting deadlines and restricted-requirement obligations stay on the same timeline until they are met.',
                        icon: 'FaCheckCircle'
                    }
                ]
            },
            {
                id: 'donors',
                title: 'Donors',
                desc: 'A donor list built for a development conversation: last gift, repeat status, and where each person sits in the funnel from awareness to volunteering to giving. One-click thank-yous are drafted for your review, never sent on their own.\n\nWhat to provide: your existing donor spreadsheet, exactly as it is. Import it via CSV and the workspace does the mapping. Gift history matters more than tidy columns.',
                icon: 'FaUsers'
            },
            {
                id: 'programs',
                title: 'Programs and Impact',
                desc: 'Track programs, budgets, milestones, and outcomes. If you run many programs, this is your operating view; if you run one or two, the emphasis shifts to impact reporting: raw field notes go in, an organized, designed report comes out.\n\nWhat to provide: program budgets, milestone dates, and outcome stories in whatever form they exist. For communities that cannot share identity, anonymous headcounts are a first-class metric; no PII is required to prove attendance.',
                icon: 'FaHistory'
            },
            {
                id: 'funding',
                title: 'Funding Links',
                desc: 'The only money surface at launch, on purpose. Link each grant to the programs it funds and each program to the grants that fund it, with restriction labels (unrestricted, temporarily restricted, restricted) at the linkage level. It answers "where should this money come from" without touching your books.\n\nWhat to provide: which grant funds which program, and the restriction terms from the award. This is a labeling layer, deliberately not a ledger.',
                icon: 'FaLink'
            },
            {
                id: 'library',
                title: 'Library and Files',
                desc: 'The file layer of the workspace: 990s, board minutes, policies, past applications, impact reports. Anything in the Library becomes part of the record Phil can read and cite.\n\nWhat to provide: the documents you reach for when a funder asks a question. If you would attach it to an email twice a year, it belongs here once.',
                icon: 'FaDatabase'
            },
            {
                id: 'team',
                title: 'Team and Roles',
                desc: 'Access is rooted at your executive director and granted by role, enforced in the database itself. Staff and volunteers see what their role allows and nothing else.\n\nWhat to provide: invite the people who actually touch grants and donors first. Roles can widen later; least privilege is the default for a reason.',
                icon: 'FaUserCog'
            },
            {
                id: 'settings',
                title: 'Settings',
                desc: 'Your public story editor, verification, payments, and billing live here. Verification is free and two-step: confirm your identity, then confirm the organization against IRS records. Connecting Stripe happens here too, and it is what lets donations flow directly to your bank when giving is enabled.\n\nWhat to provide: a current mission statement and a real contact email. Verification and Stripe Connect are the two switches that take you from private workspace to public, donatable presence.',
                icon: 'FaCog'
            }
        ],
        interactiveSteps: [
            {
                title: 'Start with grants and donors',
                desc: 'Load the Grants and Donors tabs first. They need zero onboarding and pay for the habit immediately.',
                icon: 'FaRocket'
            },
            {
                title: 'Deepen the record',
                desc: 'Add programs, funding links, and Library documents as they come up. Each addition makes Phil’s drafts and answers more specific.',
                icon: 'FaDatabase'
            }
        ]
    },
    'Phil AI': philAiSection,
    'Create your workspace': {
        title: 'Create your workspace',
        subtitle: 'Sign In, Pick Your Org, Start Working',
        description: 'Mind Light works like other workspace products: create your account, connect your organization, and invite teammates. We pre-fill what we already know from public nonprofit records so you spend less time on data entry.\n\nThe first person to set up a workspace for an organization becomes the natural admin; everyone else joins that same workspace with a simple team flow, with no parallel claim process.\n\nVerification is a separate, free step you can take whenever you are ready: it confirms your identity and your organization against IRS records, and it is what unlocks your public profile.',
        metadata: {
            steps: 'Find → Sign Up → Workspace',
            time: 'A Few Minutes',
            cost: 'Free to Start',
            verification: 'Free, IRS-Backed'
        },
        keyPoints: [
            'Your nonprofit is likely already in the directory: just search for it.',
            'Create your account and you’re in.',
            'No lengthy approval process.',
            'Invite your team anytime after setup.',
            'Verify when ready: free, and it unlocks your public presence.'
        ],
        interactiveSteps: [
            { title: 'Find Your Nonprofit', desc: 'Search by name from the homepage. If it is missing or the details look wrong, add it yourself.', icon: 'FaSearch' },
            { title: 'Create Your Account', desc: 'Sign up with your email and set a password. That’s the whole process.', icon: 'FaUserCog' },
            { title: 'Start Working', desc: 'You’re in. Upload a grant document, import donors, describe a program, and the record starts building immediately.', icon: 'FaCheckCircle' }
        ]
    },
    'Security and Privacy': {
        title: 'Security and Privacy',
        subtitle: 'Encryption, Isolation, and Audit Trails',
        description: 'All data is encrypted at rest (AES-256) and in transit (TLS 1.2+). The database runs on Supabase (PostgreSQL), which maintains SOC 2 Type II compliance. Every query passes through row-level security policies, so users only see data they are authorized to access.\n\nPhil reads your records at the moment of a task rather than learning them, and we do not train any model on your organizational data. When a task needs an AI model, the records it needs go to that model, and our Privacy Policy names the companies involved. Phil does keep a durable memory of operational facts drawn from your conversations, and you can review, correct, or forget any of it under Knowledge Hub > Memories.\n\nEvery action in the platform is logged in an audit trail: actor, action, resource, and for AI-driven actions, the reasoning. Permission changes, data access, and financial transactions are all recorded.\n\nAuthentication supports email/password, magic links, OAuth, and multi-factor authentication.',
        metadata: {
            encryption: 'AES-256 at Rest, TLS 1.2+ in Transit',
            infrastructure: 'SOC 2 Type II (Supabase)',
            access: 'Row-Level Security on Every Query',
            ai: 'No Model Training, Memory You Control'
        },
        keyPoints: [
            'AES-256 encryption at rest, TLS 1.2+ in transit.',
            'Row-level security enforced at the database layer.',
            'Phil keeps a durable memory you can review, correct, or forget.',
            'Full audit trail: actor, action, resource, and AI reasoning.',
            'Auth: email, magic link, OAuth, MFA.',
            'Infrastructure SOC 2 Type II compliance via Supabase.'
        ],
        interactiveSteps: [
            { title: 'Data Isolation', desc: 'Each workspace is isolated. Row-level security policies prevent cross-tenant data access at the database level.', icon: 'FaShieldAlt' },
            { title: 'AI Governance', desc: 'Phil operates under strict governance: reviewable memory, audit logs, approval-gated actions, and zero training on user data.', icon: 'FaRocket' }
        ]
    },
    'Data Sources': {
        title: 'Data Sources',
        subtitle: 'Where the Record Comes From',
        description: 'Mind Light builds nonprofit profiles from authoritative public sources, keyed by EIN. The IRS Business Master File provides the registry of tax-exempt organizations. Form 990 annual filings provide financial data, leadership, and program descriptions. ProPublica Nonprofit Explorer provides additional enrichment. Mapbox provides geocoding for map placement.\n\nPublic data is the floor, not the ceiling. Your workspace record sits on top of it: what your team adds about grants, donors, and programs stays private to you, while the public layer keeps your directory profile honest and current.\n\nEvery data point includes lineage tracking: you can trace any number on a profile back to its source filing.',
        metadata: {
            primary: 'IRS BMF + Form 990',
            enrichment: 'ProPublica + Mapbox',
            key: 'EIN, One Record per Organization',
            lineage: 'Full Source Tracking'
        },
        keyPoints: [
            'IRS Business Master File as the authoritative nonprofit registry.',
            'Form 990 filings for financials, leadership, and programs.',
            'ProPublica Nonprofit Explorer for additional enrichment.',
            'Your private workspace data sits above the public layer, never mixed into it.',
            'Data lineage tracking from source to display.'
        ],
        interactiveSteps: [
            { title: 'Data Pipeline', desc: 'We index IRS BMF, Form 990, ProPublica, and Mapbox through automated ingestion pipelines with validation at each stage.', icon: 'FaDatabase' }
        ]
    },
    'Architecture': {
        title: 'Technical Architecture',
        subtitle: 'The Stack Behind Mind Light',
        description: 'Mind Light runs on a modern composable stack. The frontend is React 18 with Framer Motion for animations and Mapbox GL for geospatial rendering. The backend is Supabase (PostgreSQL with row-level security) with Deno Edge Functions for serverless compute. Payments flow through Stripe.\n\nPhil runs on frontier model APIs behind a governed harness: scoped read tools over your record, and actions that stop for human approval. Vector embeddings power semantic search; the world model supplies organizational context at read time rather than through training.\n\nThis architecture was chosen deliberately. Supabase provides enterprise PostgreSQL with built-in auth, real-time subscriptions, and storage without managing infrastructure. Deno Edge Functions run close to users. Stripe handles PCI compliance.',
        metadata: { database: 'PostgreSQL (Supabase)', compute: 'Deno Edge Functions', payments: 'Stripe', ai: 'Frontier Models via Governed Harness' },
        keyPoints: [
            'React 18 + Framer Motion + Mapbox GL frontend.',
            'Supabase PostgreSQL with row-level security and real-time subscriptions.',
            'Deno Edge Functions for serverless compute.',
            'Stripe for PCI-compliant payment processing.',
            'Frontier model APIs behind a governed tool harness.'
        ],
        isSystemArchitecture: true,
        layers: [
            {
                id: 'user-facing',
                title: 'Frontend',
                tech: ['React 18', 'Framer Motion', 'Mapbox GL', 'Three.js'],
                rationale: 'React for ecosystem maturity, Framer Motion for animation, Mapbox for geospatial, Three.js for interactive 3D elements.'
            },
            {
                id: 'intelligence',
                title: 'AI Layer',
                tech: ['Frontier Model APIs', 'Vector Embeddings', 'World-Model Retrieval'],
                rationale: 'Phil is a harness, not a chat box: scoped read tools over your record, approval-gated actions, and audit logging on every step. Context arrives at read time; nothing is trained on your data.'
            },
            {
                id: 'backend',
                title: 'Backend',
                tech: ['Supabase Edge Functions', 'Deno Runtime', 'REST API'],
                rationale: 'Deno Edge Functions run serverless compute close to users. Supabase handles auth, storage, and real-time sync.'
            },
            {
                id: 'database',
                title: 'Data Layer',
                tech: ['PostgreSQL', 'Supabase Storage', 'Audit Logs'],
                rationale: 'PostgreSQL with row-level security as the enforcement layer. Supabase Storage for the Library. Every mutation logged for auditability.'
            }
        ],
        interactiveSteps: []
    },
    'Pricing': {
        title: 'Pricing',
        subtitle: 'Flat Organization Pricing ($0, $50, $250, Enterprise) With Unlimited Team Members',
        description: 'Every Mind Light workspace includes unlimited team members with zero per-seat or per-task fees. Standard is free forever: default workspace widgets, Phil in Suggest mode, starter organization Phil usage capacity, grant discovery and Suggest-mode drafting, donor management, programs, and funding links. Mind Light Plus ($50/month) adds standard monthly organization Phil usage capacity, Approve mode, up to 5 custom widgets plus installing shared widgets and shared kits, AI Grant Writer, Phil on iMessage and live voice, and finances. Pro ($250/month) adds expanded monthly organization Phil usage capacity, Auto mode, unlimited custom widgets and custom kit authoring, Form 990 prep, audit packets, full funder grant reports, and Donor Intelligence. Enterprise offers custom organization usage capacity, multi-chapter governance, and dedicated rollout support: reach out for pricing and choose a time to meet on Calendly.\n\nRecords, card-grid tools, CSV imports, human approvals, and org exports never consume usage capacity and remain fully operational if monthly Phil usage reaches its limit. Organization admins can add one-time rollover $20, $50, or $100 organization usage top-up packs anytime without changing tiers.\n\nVerification is free on every tier and always will be: it is a trust step, not a product gate, and no payment ever changes how trustworthy an organization appears.\n\nAll tiers include 0% platform fees on donations. Stripe processing is at cost. Upgrade or downgrade anytime from Settings.',
        metadata: {
            free: 'Unlimited Team · Starter Capacity',
            plus: '$50/month · Standard Org Capacity',
            pro: '$250/month · Expanded Org Capacity',
            enterprise: 'Reach out for pricing',
            fees: '0% on All Tiers'
        },
        keyPoints: [
            'Unlimited team members on every plan with zero per-seat or per-task fees.',
            'Free: default workspace widgets, Phil in Suggest mode, starter org usage capacity, grant discovery and Suggest-mode drafting, donor management, and up to 3 programs.',
            'Plus ($50/mo): standard monthly org Phil usage capacity, Approve mode, up to 5 custom widgets + shared kits, AI Grant Writer, iMessage & live voice, and finances.',
            'Pro ($250/mo): expanded monthly org Phil usage capacity, Auto mode, unlimited custom widgets & custom kit authoring, Form 990 prep, audit packets, full grant reports, and Donor Intelligence.',
            'Optional one-time rollover $20, $50, or $100 organization usage top-up packs when monthly Phil usage reaches its limit; records and tools never lock out.',
            'Enterprise: custom org usage capacity and multi-chapter governance via Calendly.',
            'Verification is free and never affects trust signals.',
            '0% platform fees on donations across all tiers.'
        ],
        interactiveSteps: [
            { title: 'Start Free With Your Whole Team', desc: 'Create a workspace on Standard and invite your entire staff and board with no seat caps.', icon: 'FaRocket' },
            { title: 'Scale Organization Capacity', desc: 'Move to Plus for Approve mode and custom widgets, Pro for Auto mode and expanded capacity, or add usage top-up packs anytime from Settings.', icon: 'FaChartLine' }
        ]
    },
    'Support': {
        title: 'Getting Help',
        subtitle: 'Documentation, Email, and Changelog',
        description: 'This Guide covers the platform tab by tab. For questions not covered here, reach out to our team at hello@mindlight.studio.\n\nWe publish a Changelog with every release: new features, improvements, and fixes. Feature requests are welcome through our support email.',
        metadata: { guide: 'This Page', support: 'hello@mindlight.studio', updates: 'Changelog' },
        keyPoints: [
            'This Guide is the primary reference for using the application.',
            'Email support at hello@mindlight.studio.',
            'Changelog tracks every release.',
            'Feature requests welcome via email.'
        ],
        interactiveSteps: [
            { title: 'Read the Changelog', desc: 'See what shipped in each release, including new features, improvements, and fixes.', icon: 'FaCode' },
            { title: 'Contact Support', desc: 'Reach our team at hello@mindlight.studio for technical questions, account help, or feature requests.', icon: 'FaUsers' }
        ]
    }
};
