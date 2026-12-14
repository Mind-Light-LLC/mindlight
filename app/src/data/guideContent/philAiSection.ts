/**
 * Guide content for the "Phil AI" section. Extracted from `guideContent.ts` to
 * keep that file under the modularity cap; re-assembled there under the same key.
 *
 * Every entry in `capabilities` carries a `workspace` id from
 * `guideWorkspaceItems.ts`, which is what the Guide's gallery groups by. Add a
 * capability and it lands under its tab automatically; name a tab that is not in
 * that registry and it lands under "Across the workspace" rather than vanishing.
 *
 * `media` is filmed from the seeded demo org against prod data. Four of the
 * fourteen carry a clip as of 2026-08-20 (`ask`, `grant-find`, `donors`,
 * `governance`); the rest render the Guide's "clip in production" band. Two were
 * shot and NOT shipped, and the reason is the same in both cases, that the
 * footage did not show what the card claims: `grant-draft` opens on an empty
 * "Untitled application" editor because the demo org has no worked grant, and
 * the rolling-out ten have no distinct screen to film yet. Only an `available`
 * capability may carry footage, which `guideWorkspaceItems.test.ts` enforces.
 *
 * `status` is a claim about the PRODUCT and is checked against the code, not
 * against intent. Three entries were corrected on 2026-08-20 against the live
 * tool surface (`supabase/functions/_shared/philV3/agent/actionTools.ts`, which
 * holds exactly three visibility toggles and no create verb) and against
 * `WORKSPACE_NAV_PILLS`:
 *
 *   - `campaign` and `event` claimed "available" and told the reader to "approve
 *     to create it". Phil holds no create verb for either. Both are now
 *     "rolling-out" and describe what Phil actually does today, which is draft
 *     the thing and hand it to you.
 *   - `campaign` also pointed at the Fundraising tab, which is config-hidden
 *     pre-launch, so it sits under "Arriving next" rather than in the rail.
 *   - `donors` told the reader Phil would add a donor. Phil reads and ranks the
 *     donor record; adding and importing are yours.
 */
export const philAiSection = {
  title: 'Phil AI',
  subtitle: 'Your AI Assistant for Grants, Campaigns, Events, and Reports',
  description:
    'Phil is the AI assistant that works inside your workspace. Phil is not a generic chatbot: it works from your organizational record of grants, donors, programs, and files, and it can take actions, drafting grant proposals, ranking donor prospects, and assembling board reports.\n\nPhil operates through a conversational interface with support for file attachments. You can upload documents for context, and Phil will incorporate them into its reasoning. Conversations are persisted so you can pick up where you left off.\n\nPhil reads your data context to perform a task rather than learning it, so your data is never used to train any model. Phil does carry memory between sessions: it keeps a durable record of operational facts drawn from your conversations, and you can review, correct, or forget any of it under Knowledge Hub > Memories.',
  metadata: {
    governance: 'Phil drafts, a human approves, audited',
    context: 'Your Grants + Donors + Programs',
    actions: 'Draft, Rank, Report',
    // Was 'Stateless - No Data Retention', which contradicted both this section's own
    // description and the product: conversations and Phil memory are both persisted, and
    // assistant chat logs are kept on a per-plan retention window.
    privacy: 'No model trained on you. Memory you can review or forget.',
  },
  keyPoints: [
    'Drafts grant proposals using your boilerplate, program data, and financials.',
    'Ranks your donor list for major-gift potential from real giving history.',
    // Was 'Creates campaigns and events through guided conversational workflows.'
    // Phil holds no create verb for either; it drafts and you confirm.
    'Drafts the plan for a campaign or an event from your data. Creating it stays your step.',
    'Assembles board-ready reports from your actual organizational data.',
    'Supports file attachments for additional context in conversations.',
    'Conversations and Phil’s memory both persist. Review, correct, or forget any of it under Knowledge Hub > Memories.',
  ],
  interactiveSteps: [
    {
      title: 'Start a Conversation',
      desc: 'Open Phil from your dashboard. Ask a question, request a draft, or start a workflow. Phil understands your organizational context.',
      icon: 'FaTerminal',
    },
    {
      title: 'Use Quick Starts',
      desc: 'Phil offers pre-built job templates: draft a grant, plan a campaign or an event, generate a report. Pick one and Phil guides you through it.',
      icon: 'FaRocket',
    },
    {
      title: 'Attach Documents',
      desc: 'Upload files for Phil to reference. Grant RFPs, donor reports, financial statements: Phil incorporates them into its reasoning.',
      icon: 'FaFileAlt',
    },
  ],
  capabilities: [
    {
      id: 'ask',
      workspace: 'home',
      title: 'Ask anything about your org',
      status: 'available',
      icon: 'FaTerminal',
      summary: 'Grounded answers from your real data, not generic advice.',
      detail:
        'Open Phil from anywhere in your workspace and ask in plain language. Phil answers from your actual records, so a question like how giving trended last quarter returns your numbers, not a guess.',
      how: [
        'Open Phil from the workspace bar or the Home conversation.',
        'Ask a question or describe what you want to do.',
        'Phil pulls the relevant records, answers, and offers next steps.',
      ],
      window: 'Phil conversation panel',
      media: {
        clip: '/videos/guide/phil-ask-your-org.mp4',
        poster: '/videos/guide/phil-ask-your-org.jpg',
        alt: 'Home, then Phil opens. A question about this year’s top donors, tool chips as Phil reads the donor records, then a ranked answer with a table and what to do about each one.',
      },
    },
    {
      id: 'strategize',
      workspace: 'home',
      title: 'Get grounded next actions',
      status: 'rolling-out',
      icon: 'FaRocket',
      summary: 'A short list of what to do next, drawn from your data.',
      detail:
        'Phil reviews your current state and proposes concrete next actions, each tied to something real in your workspace rather than generic advice.',
      how: ['Ask Phil what to focus on.', 'Review the proposed actions.', 'Pick the ones to run.'],
      window: 'Strategy suggestions',
    },
    {
      id: 'grant-find',
      workspace: 'grants',
      title: 'Find matching grants',
      status: 'available',
      icon: 'FaSearch',
      summary: 'Surface opportunities that fit your profile.',
      detail:
        'Phil searches grant opportunities and flags strong matches based on your mission, programs, and size, so you spend time on the ones worth pursuing.',
      how: [
        'Open the Grant Orchestrator.',
        'Ask Phil to find grants for a focus area or program.',
        'Add the strong matches to your pipeline.',
      ],
      window: 'Grant Orchestrator, discovery',
      media: {
        clip: '/videos/guide/grant-find-live-scan.mp4',
        poster: '/videos/guide/grant-find-live-scan.jpg',
        alt: 'The Grants board, then Find grants for us. Phil scans the live web and comes back with two funders, each matched to a program the organization already runs, each citing the funder page it was read from, and a note naming what the pages did not state.',
      },
    },
    {
      id: 'grant-draft',
      workspace: 'grants',
      title: 'Draft a proposal',
      status: 'available',
      icon: 'FaCode',
      summary: 'A first draft built from your boilerplate, programs, and financials.',
      detail:
        'Phil structures the narrative, pulls your mission and numbers from the workspace, and matches tone to the funder. You review and approve before anything is saved.',
      how: [
        'Pick a grant in your pipeline.',
        'Ask Phil to draft the proposal.',
        'Review the draft, edit, and approve.',
      ],
      window: 'Grant draft',
    },
    {
      id: 'grant-review',
      workspace: 'grants',
      title: 'Review and strengthen',
      status: 'rolling-out',
      icon: 'FaCheckCircle',
      summary: 'A second read that checks the draft against the requirements.',
      detail:
        'Phil reviews a draft against the funder requirements and flags gaps, weak sections, and compliance issues to fix before you submit.',
      how: [
        'Open a draft.',
        'Ask Phil to review it against the RFP.',
        'Work through the flagged items.',
      ],
      window: 'Grant review',
    },
    {
      id: 'grant-track',
      workspace: 'grants',
      title: 'Submit, track, and record outcomes',
      status: 'rolling-out',
      icon: 'FaLayerGroup',
      summary: 'Keep every application moving and capture the result.',
      detail:
        'Move applications through review, awarded, or declined, and record the outcome so your board reporting and your future drafts learn from it.',
      how: [
        'Update each application stage in the pipeline.',
        'Record the decision when it lands.',
        'Phil keeps the audit trail for reporting.',
      ],
      window: 'Grant pipeline',
    },
    {
      id: 'donors',
      workspace: 'donors',
      title: 'Rank your donors by potential',
      status: 'available',
      icon: 'FaUsers',
      summary: 'Surface who to call next, from real giving history.',
      detail:
        'Ask Phil who your top donors are, who has lapsed, or who is worth a major-gift conversation. Phil reads the donor record and comes back with a ranked list and a reason for each name. Adding donors and importing your list stay your step; Phil reads what is there.',
      how: [
        'Add a donor or import your list from a spreadsheet.',
        'Ask Phil who to prioritize, or who has gone quiet.',
        'Work the prospects Phil surfaces, with the giving history behind each one.',
      ],
      window: 'Donor intelligence',
      media: {
        clip: '/videos/guide/donors-rank.mp4',
        poster: '/videos/guide/donors-rank.jpg',
        alt: 'The Donors tab: twelve people who need you this week and twelve close to lapsing, then the thank-you queue, then the reaching-out list with each donor’s last gift, lifetime total, and how far past your giving cadence they are.',
      },
    },
    {
      id: 'mission',
      workspace: 'programs',
      title: 'Shape your mission ledger',
      status: 'rolling-out',
      icon: 'FaHistory',
      summary: 'Set your mission, pillars, and aspirations as living records.',
      detail:
        'Phil helps you seed and refine your mission, pillars, and aspirations, so the rest of the platform, from grants to campaigns, speaks in one consistent voice.',
      how: [
        'Ask Phil to start or refine your mission ledger.',
        'Review the proposed pillars and aspirations.',
        'Approve to save them.',
      ],
      window: 'Mission ledger',
    },
    {
      id: 'reports',
      workspace: 'financials',
      title: 'Build board-ready reports',
      status: 'rolling-out',
      icon: 'FaChartLine',
      summary: 'Turn your real numbers into a clean report or card.',
      detail:
        'Phil assembles reports and structured cards from your actual financials, programs, and outcomes, ready to share with your board.',
      how: [
        'Ask Phil for a report on a period or program.',
        'Review the generated report.',
        'Export or share it.',
      ],
      window: 'Reports and cards',
    },
    {
      id: 'event',
      workspace: 'events',
      title: 'Plan an event',
      status: 'rolling-out',
      icon: 'FaVideo',
      summary: 'Work out the shape of the event with Phil, then create it yourself.',
      detail:
        'Describe the event and Phil works through the date, the guest list, and what needs to happen first, using your donor and program records. Creating the event is still your step: Phil cannot write one into your workspace yet, and it will tell you so rather than pretend it did.',
      how: [
        'Describe the event to Phil.',
        'Work through the plan Phil proposes, including who to invite and why.',
        'Create the event on the Events tab, where it also earns a pin on the Giving Map.',
      ],
      window: 'Events tab',
    },
    {
      id: 'team-task',
      workspace: 'team',
      title: 'Post a task to a teammate',
      status: 'rolling-out',
      icon: 'FaUserCog',
      summary: 'Hand work to a teammate through the same approval trail.',
      detail:
        'Send a task to another member of your team. It appears in their Needs-you inbox on Home and is routed through your approval and audit trail, not a side channel.',
      how: [
        'Open the task composer on Home.',
        'Pick a teammate and describe the task.',
        'It is sent for approval, then lands in their inbox.',
      ],
      window: 'Post a task composer',
    },
    {
      id: 'attach',
      workspace: 'everywhere',
      title: 'Bring in a document',
      status: 'available',
      icon: 'FaFileAlt',
      summary: 'Attach a file and Phil reasons over it alongside your data.',
      detail:
        'Upload a grant RFP, a donor report, or a financial statement. Phil folds it into its reasoning for the task at hand.',
      how: [
        'Attach a file in the conversation.',
        'Tell Phil what to do with it.',
        'Phil uses it as context for drafts and answers.',
      ],
      window: 'Attachment in the conversation',
    },
    {
      id: 'governance',
      workspace: 'everywhere',
      title: 'Every write is governed',
      status: 'available',
      icon: 'FaShieldAlt',
      summary: 'Phil drafts, a human approves, and it is all audited.',
      detail:
        'Nothing Phil does changes your records on its own. Each action becomes a work item that the right person approves, and every step is written to an audit trail. Phil also respects each teammate role, so it never surfaces or acts on something a person is not permitted to see.',
      how: [
        'Phil proposes an action.',
        'It is routed to the right approver as a work item.',
        'On approval it runs, and the trail records who did what.',
      ],
      window: 'Approval and audit trail',
      media: {
        clip: '/videos/guide/governance-approvals.mp4',
        poster: '/videos/guide/governance-approvals.jpg',
        alt: 'Home, with four actions waiting on approval, opening into the trail: a drafted grant application, twelve drafted thank-you notes, a reconciliation with two anomalies flagged, and a compiled outcomes report, each one still waiting for a person.',
      },
    },
    {
      id: 'campaign',
      workspace: 'arriving',
      title: 'Launch a campaign',
      status: 'rolling-out',
      icon: 'FaBullseye',
      summary: 'Built, and waiting on the Fundraising tab to open.',
      detail:
        'Phil walks you through the case, the timeline, and the pledge structure, and drafts the campaign from your programs and giving history. The Fundraising tab it lives on is closed while we finish pre-launch, so today the draft is something you take away rather than something Phil files.',
      how: [
        'Tell Phil the campaign goal and timeline.',
        'Review the structure Phil proposes.',
        'Keep the draft. When Fundraising opens, it becomes one confirmation.',
      ],
      window: 'Campaign builder',
    },
  ],
};
