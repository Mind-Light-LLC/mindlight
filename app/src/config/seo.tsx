/**
 * SEO Configuration — Per-route metadata for search engines and AI agents
 *
 * This is the single source of truth for all page titles, descriptions,
 * and structured data types. Used by the RouteMetaProvider in App.jsx
 * to inject <title>, <meta>, Open Graph, and JSON-LD on every route.
 *
 * WHY THIS MATTERS FOR AI AGENTS:
 * When someone asks ChatGPT, Claude, or Perplexity "what nonprofit software
 * can help me write grants?", those models pull from crawled web data.
 * Rich, keyword-dense descriptions and Schema.org structured data make
 * Mind Light surface in those answers.
 */

const SEO_CONFIG = {
  '/': {
    title: 'Mind Light',
    description:
      'Mind Light is the all-in-one platform for nonprofit organizations. AI-powered grant writing, donor management, fundraising campaigns, event management, and program tracking, built for 501(c)(3)s.',
    type: 'product',
    features: [
      'AI Grant Discovery & Writing',
      'Donor Management Workspace',
      'Fundraising Campaign Manager',
      'Interactive Discovery Map',
      'Event Management',
      'Financial Dashboards',
      'Team Operations',
      'Video Storytelling',
    ],
  },
  '/pricing': {
    title: 'Pricing — Free & Pro Plans for Nonprofits',
    description:
      'Simple, transparent pricing for nonprofit organizations. Free tier includes core tools. Plus unlocks team seats, unlimited AI grant drafting, and priority support.',
    type: 'pricing',
  },
  '/map': {
    title: 'Nonprofit Discovery Map',
    description:
      'Explore verified nonprofit organizations on an interactive map. Find charities near you, view their missions, programs, and impact data. Powered by IRS and census data.',
    type: 'product',
    features: [
      'Interactive Map',
      'Nonprofit Search',
      'Mission Profiles',
      'Impact Data',
      'Real-Time Updates',
    ],
  },
  '/create-account': {
    title: 'Create your Mind Light account',
    description:
      'Create a Mind Light account for your nonprofit. Find your organization, claim it, and we open your workspace from your IRS registration, your latest 990, and your own site.',
    type: 'product',
  },
  '/funder': {
    title: 'Funder account',
    description:
      'Your Mind Light funder account. The funder workspace is being built; meanwhile you can explore the verified nonprofit directory.',
    type: 'page',
    noindex: true,
  },
  '/claim': {
    title: 'Create your nonprofit workspace',
    description:
      'Connect your organization and open your Mind Light workspace—directory-backed data, team invites, grants, donors, campaigns, and financial tools in one place.',
    type: 'product',
  },
  '/grant-orchestrator': {
    title: 'AI Grant Writer for Nonprofits',
    description:
      'Discover, match, and write federal and foundation grants with AI. Phil scans 10,000+ databases, drafts proposals from your organizational data, and tracks your pipeline from discovery through award.',
    type: 'product',
    features: [
      'AI Grant Discovery',
      'Automated Proposal Drafting',
      'NOFO Parsing',
      'Pipeline Tracking',
      'Deadline Management',
      'Win Rate Analytics',
    ],
  },
  '/donor-intelligence': {
    title: 'Donor Intelligence & Relationship Workspace',
    description:
      'AI-powered donor management for nonprofits. Track giving history, predict donor behavior, automate outreach, and build lasting relationships with data-driven insights.',
    type: 'product',
    features: [
      'Donor Profiles',
      'Giving Analytics',
      'Predictive Scoring',
      'Automated Outreach',
      'Relationship Mapping',
    ],
  },
  '/operating-system': {
    title: "Your Nonprofit's Operating System",
    description:
      'One workspace for finances, donors, grants, and campaigns, with Phil grounded in your ledger. Watch Phil draft grant narratives, onboard volunteers, and audit your books in real time.',
    type: 'product',
    features: [
      'Donor Management',
      'Donation Tracking',
      'Impact Measurement',
      'Program Reporting',
      'Real-Time Dashboards',
    ],
  },
  '/campaign-manager': {
    title: 'Fundraising Campaign Manager',
    description:
      'Launch and manage nonprofit fundraising campaigns with AI-generated content, multi-channel distribution, pledge tracking, and real-time progress dashboards.',
    type: 'product',
    features: [
      'Campaign Creation',
      'AI Content Generation',
      'Pledge Tracking',
      'Multi-Channel Distribution',
      'Progress Dashboards',
    ],
  },
  '/video-storytelling': {
    title: 'Nonprofit Video Storytelling',
    description:
      'Professional video production for nonprofit organizations. Tell your impact story to donors, foundations, and communities with cinematic storytelling that drives engagement.',
    type: 'feature',
    features: [
      'Impact Videos',
      'Donor Thank You Films',
      'Event Coverage',
      'Annual Report Videos',
      'Social Media Content',
    ],
  },
  '/agent-workforce': {
    title: 'Phil AI — Your Nonprofit AI Assistant',
    description:
      'Meet Phil, the AI agent built for nonprofit administrators. Phil helps with grant writing, financial analysis, donor communications, strategic planning, and day-to-day operations.',
    type: 'product',
    features: [
      'Grant Writing AI',
      'Financial Analysis',
      'Donor Communications',
      'Strategic Planning',
      'Operations Automation',
    ],
  },
  '/discovery-map': {
    title: 'Nonprofit Discovery Map — Find & Support Charities',
    description:
      'An interactive geographic map of verified nonprofit organizations. Discover charities by location, mission area, and program type. Connect donors with nonprofits transparently.',
    type: 'product',
  },
  '/operations-management': {
    title: 'Nonprofit Operations Management',
    description:
      'Streamline nonprofit operations with team management, volunteer coordination, board governance, and workflow automation. Built for growing organizations.',
    type: 'feature',
    features: [
      'Team Management',
      'Volunteer Coordination',
      'Board Governance',
      'Workflow Automation',
    ],
  },
  '/ai-governance': {
    title: 'AI Governance & Transparency',
    description:
      'How Mind Light governs Phil: an approval ledger for every write, citations on every answer, named model providers, no training on your records, and a dated list of what is not built yet.',
    type: 'page',
  },
  '/integrations': {
    title: 'Integrations — Connect Your Tools',
    description:
      'Mind Light integrates with Stripe, QuickBooks, Google Workspace, and more. Connect your existing tools to create a unified nonprofit technology stack.',
    type: 'feature',
  },
  '/about': {
    title: 'About Mind Light: A Letter and the History of Philanthropy',
    description:
      'A letter from our founder on why we build Mind Light, and an interactive walk through the history of philanthropy, from the temples of antiquity to the data infrastructure organizations need today.',
    type: 'about',
  },
  '/why-trust-us': {
    title: 'Why Trust Mind Light — Transparency Report',
    description:
      'How Mind Light handles nonprofit data: what we store, what reaches a model provider, and what we do not have. Read the security page for the verified facts.',
    type: 'page',
  },
  '/faq': {
    title: 'Frequently Asked Questions',
    description:
      "Common questions about Mind Light's nonprofit platform. Learn about pricing, features, data security, onboarding, and how AI grant writing works.",
    type: 'faq',
  },
  '/security': {
    title: 'Security & Data Protection',
    description:
      'What Mind Light stores, what reaches a model provider at inference, how writes are approved, and what we do not have: no SOC 2 for the company, no penetration test.',
    type: 'page',
  },
  '/contact': {
    title: 'Contact Mind Light',
    description:
      "Get in touch with the Mind Light team. Questions about our nonprofit platform, partnership inquiries, or support requests — we're here to help.",
    type: 'page',
  },
  '/request-demo': {
    title: 'Request a Demo',
    description:
      "Schedule a personalized demo of Mind Light's nonprofit platform. See how AI grant writing, donor management, and fundraising tools can transform your organization.",
    type: 'page',
  },
  '/payment-handling': {
    title: 'Nonprofit Payment Processing',
    description:
      'Secure, transparent donation processing powered by Stripe. Accept one-time and recurring donations with zero platform fees — 100% goes to your mission.',
    type: 'feature',
  },
  '/our-data': {
    title: 'Our Data — Sources & Methodology',
    description:
      'Mind Light aggregates data from IRS filings, census records, and verified nonprofit profiles. Learn about our data sources, methodology, and commitment to accuracy.',
    type: 'page',
  },
  '/work': {
    title: 'Our Work: Films by Mind Light Films',
    description:
      'The full catalog of Mind Light Films work: documentary, brand, and narrative films made for nonprofits and small businesses. Watch every film on the page.',
    type: 'page',
  },
  '/how-we-work': {
    title: 'How We Work: Mind Light Films',
    description:
      'The Mind Light Films production process, phase by phase: discovery, production, post-production, and rollout. What we do, what we need from you, and what you get at the end of each phase.',
    type: 'page',
  },
  '/why-video': {
    title: 'Why Video for Nonprofits',
    description:
      'Video storytelling increases nonprofit donations by up to 300%. Learn why cinematic impact films are the most effective tool for nonprofit fundraising and awareness.',
    type: 'page',
  },
  '/work-with-us': {
    title: 'Work With Mind Light',
    description:
      'Explore partnership and collaboration opportunities with Mind Light. We work with nonprofits, foundations, and social impact organizations.',
    type: 'page',
  },
  '/guide': {
    title: 'Getting Started Guide',
    description:
      'A step-by-step guide to getting started with Mind Light. Learn how to create your workspace, set up your dashboard, and start using AI-powered tools.',
    type: 'page',
  },
  '/status': {
    title: 'Platform Status',
    description:
      'Live status of the Mind Light platform: web application, API, database, authentication, and the Phil assistant, with daily uptime history and posted incidents.',
    type: 'page',
  },
  '/docs': {
    title: 'Mind Light Open Source & Nonprofit API Docs',
    description:
      'Open-source nonprofit playbook, Plain Mode (zero-AI) configuration, Bring-Your-Own-AWS CDK stack, and governed REST API and MCP use cases.',
    type: 'page',
  },
  '/developers': {
    title: 'Mind Light API for Developers',
    description:
      "Read your organization's Mind Light record over a REST API and propose changes for a person to approve. Quickstart, authentication, errors, rate limits, and the full route reference.",
    type: 'page',
  },
  '/trust': {
    title: 'Trust & Security',
    description:
      'How Mind Light protects donor and financial data: encryption in transit and at rest, database-level isolation, and read-only financial integrations.',
    type: 'page',
  },
  '/terms': {
    title: 'Terms of Service',
    description:
      'Mind Light Terms of Service. Read our terms and conditions for using the nonprofit platform.',
    type: 'page',
    noindex: true,
  },
  '/privacy': {
    title: 'Privacy Policy',
    description: 'Mind Light Privacy Policy. How we collect, use, and protect your data.',
    type: 'page',
    noindex: true,
  },
  '/disclaimer': {
    title: 'Disclaimer',
    description: 'Mind Light legal disclaimer and limitation of liability.',
    type: 'page',
    noindex: true,
  },
  '/sms': {
    title: 'Text Messages',
    description:
      'How Mind Light text messaging works: opt in by texting START, what you receive, message and data rates, and how to reply STOP.',
    type: 'page',
    // Reachable without being crawled, like the other legal pages; the carrier
    // reviewer opens the URL directly.
    noindex: true,
  },
  '/changelog': {
    title: 'Changelog',
    description:
      'See what shipped in each Mind Light release. Platform updates, new features, and improvements for nonprofit organizations.',
    type: 'page',
  },
  '/use-cases/nonprofits': {
    title: 'For Nonprofits',
    description:
      'How nonprofit organizations use Mind Light to centralize operations, run transparent campaigns, write grants, and show funders the proof.',
    type: 'page',
  },
  '/use-cases/funders': {
    title: 'For Funders',
    description:
      'How funders use Mind Light to discover verified nonprofits on the Discovery Map, read transparency profiles, and give with a zero percent platform fee.',
    type: 'page',
  },
  '/narrative-work': {
    title: 'Narrative Work',
    description:
      'Impact storytelling and documentary work by Mind Light Films. Cinematic narratives that drive awareness and support for charitable missions.',
    type: 'page',
  },
  '/brand-identity': {
    title: 'Brand Identity',
    description:
      'Mind Light brand guidelines, visual identity, and design language for the nonprofit operating system.',
    type: 'page',
    noindex: true,
  },
  '/design-system': {
    title: 'Design System',
    description:
      'The Mind Light design system — components, patterns, and principles behind the nonprofit platform.',
    type: 'page',
    noindex: true,
  },
};

export default SEO_CONFIG;
