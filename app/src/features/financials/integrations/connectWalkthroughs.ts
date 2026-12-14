/**
 * How an organization actually gets the credential each pasted-key connector
 * asks for, written down per provider.
 *
 * This replaced a single sentence per provider of the shape "In <Provider>,
 * open Settings and find API keys." Three of the five were wrong, and wrong in
 * the way that costs the most: they sent someone hunting through a settings menu
 * for a page that is not there.
 *
 *   Neon CRM      The key is NOT under a "Neon API keys" page. It is a toggle on
 *                 a USER record (Settings > User Management), and the org id is
 *                 on a different screen again (Settings > Organization Profile).
 *                 The old copy also guessed the org id was the subdomain.
 *   DonorPerfect  There is nothing to generate. The key is issued by their
 *                 support team on request, so "open Settings" describes a screen
 *                 that does not exist.
 *   Little Green  The LGL API page is a REQUEST FORM until LGL enables the API
 *                 on the account. The old copy read as though the token were
 *                 already sitting there.
 *
 * Every step below was read off the provider's own documentation on 2026-08-17,
 * cited per entry. Vendors move these menus, which is exactly why each entry
 * also carries a `fallback`: the sentence that tells someone what to do when the
 * screen in front of them does not match the step. A walkthrough without that is
 * a walkthrough that goes stale silently.
 *
 * Little Green Light IS in this table even though it keeps its own modal
 * (`LGLConnect`). The steps are content, not layout, and duplicating them into
 * two files is how the two copies start disagreeing.
 */

export interface ConnectStep {
  /** One action, imperative. */
  text: string;
  /** The literal menu path, rendered as a breadcrumb. Omit when there is none. */
  path?: string;
}

export interface ConnectWalkthrough {
  /** Connector key, as used by the catalog, the adapters, and the edge router. */
  key: string;
  /**
   * How the credential is obtained.
   *
   * `self-serve` the org can finish this alone, now. `request` a person at the
   * provider has to act first, so the flow has a wait in it and the heading says
   * so rather than implying a dead end is a mistake the org made.
   */
  issuance: 'self-serve' | 'request';
  /** One-sentence instruction on where to create a read-only API key in vendor settings. */
  readOnlyHint?: string;
  /** Ordered steps, each one thing the person does. */
  steps: readonly ConnectStep[];
  /** What to do when the provider's screens do not match the steps. */
  fallback: string;
  /** The provider's own page for this. */
  docsUrl: string;
  /** Link text. Names the page, so nobody has to guess where it goes. */
  docsLabel: string;
  /** What the first sync pulls, in the org's terms. */
  syncs: string;
}

const WALKTHROUGHS: readonly ConnectWalkthrough[] = [
  {
    // https://help.littlegreenlight.com/article/603-for-software-developers-using-the-lgl-api
    // "access to the API requires LGL to flip a switch in your account", and the
    // LGL API page is a short request form until they do.
    key: 'littlegreenlight',
    issuance: 'self-serve',
    steps: [
      { text: 'Sign in to Little Green Light as an administrator.' },
      {
        text: 'Open the Settings menu and choose Integration Settings.',
        path: 'Settings > Integration Settings',
      },
      {
        text: 'Find the LGL API link under Advanced Integrations.',
        path: 'Advanced Integrations > LGL API',
      },
      { text: 'Generate your API access token there and copy it.' },
    ],
    fallback:
      'If that page shows a short request form instead of a token, API access is not switched on for your account yet. Complete the form, or email support@littlegreenlight.com, and LGL enables it on their side. Only administrators can see the link at all.',
    docsUrl:
      'https://help.littlegreenlight.com/article/603-for-software-developers-using-the-lgl-api',
    docsLabel: 'Using the LGL API',
    syncs: 'Constituents, gifts, and campaigns',
  },
  {
    // https://bloomerang.com/api/rest-api  "administrators can generate API keys
    // by ... clicking the User icon in the upper right hand corner, and then
    // Edit My User."
    key: 'bloomerang',
    issuance: 'self-serve',
    steps: [
      { text: 'Sign in to Bloomerang with an administrator account.' },
      {
        text: 'Click your user icon, top right, then Edit My User.',
        path: 'User icon > Edit My User',
      },
      {
        text: 'Scroll to the API Key v2.0 section and press Generate.',
        path: 'Edit My User > API Key v2.0',
      },
      { text: 'Name the key so you recognise it later, then press Generate and copy it.' },
    ],
    fallback:
      'If there is no API Key v2.0 section on that page, the account you signed in with is not an administrator. Keys belong to a user, so ask an administrator to generate one.',
    docsUrl: 'https://bloomerang.com/api/rest-api',
    docsLabel: 'Bloomerang REST API',
    syncs: 'Constituents, transactions, and pledge schedules',
  },
  {
    // https://fundraiseup.com/docs/donorperfect/ and DonorPerfect's own API
    // fact sheet: the key comes from support, not from a settings screen.
    key: 'donorperfect',
    issuance: 'request',
    steps: [
      {
        text: 'Email support@donorperfect.com, or ask your DonorPerfect account manager, for an API key.',
      },
      {
        text: 'Tell them the User ID and email address of the DonorPerfect user the key should act as. The key inherits whatever that user can see.',
      },
      { text: 'DonorPerfect sends the key back to you.' },
      {
        text: 'Paste it below. Nothing expires while you wait, so you can close this and come back.',
      },
    ],
    fallback:
      'There is no screen inside DonorPerfect that generates this. If you have been looking through Settings for one, that is why you could not find it.',
    docsUrl: 'https://www.donorperfect.com/factsheets/api-access-feature/',
    docsLabel: 'DonorPerfect API access',
    syncs: 'Donors, gifts, and campaigns',
  },
  {
    // https://developer.kindful.com/customer/gain-api-access/  "In the 'Apps'
    // section of your Kindful Admin user account, you should see an option for
    // 'Custom Apps'", and email support if it is absent.
    key: 'kindful',
    issuance: 'self-serve',
    steps: [
      { text: 'Sign in to Kindful with an Admin user account.' },
      { text: 'Open the Apps section and look for Custom Apps.', path: 'Apps > Custom Apps' },
      { text: 'Create a custom app for Mind Light.' },
      { text: 'Copy the token it issues.' },
    ],
    fallback:
      'If Custom Apps is not in the Apps section, API access is not enabled on your account yet. Email support@kindful.com and ask them to turn it on.',
    docsUrl: 'https://developer.kindful.com/customer/gain-api-access/',
    docsLabel: 'Kindful: gain API access',
    syncs: 'People, transactions, and campaigns',
  },
  {
    // https://developer.neoncrm.com/authentication/  Org id: "Settings cog >
    // Organization Profile", Account Information section. Key: "Settings cog >
    // User Management", enable API Access on a user. The key inherits that
    // user's permissions, and Neon recommends a dedicated user per integration.
    key: 'neoncrm',
    issuance: 'self-serve',
    steps: [
      { text: 'Sign in to Neon CRM as an administrator.' },
      {
        text: 'For the Organization ID: open the Settings cog, then Organization Profile, and read it from the Account Information section.',
        path: 'Settings > Organization Profile > Account Information',
      },
      {
        text: 'For the API key: open the Settings cog, then User Management, and pick the user the key should act as. Neon recommends creating one just for this.',
        path: 'Settings > User Management',
      },
      { text: 'Turn on API Access for that user. The key appears once you do. Copy it.' },
    ],
    fallback:
      'A Neon key inherits the permissions of the user it belongs to, so that user has to be able to see accounts and donations. There is no separate "API keys" page to find.',
    docsUrl: 'https://developer.neoncrm.com/authentication/',
    docsLabel: 'Neon CRM authentication',
    syncs: 'Accounts, donations, and campaigns',
  },
  {
    key: 'monday',
    issuance: 'self-serve',
    readOnlyHint:
      'In Monday.com, open Avatar > Developers > My Access Tokens to copy your Personal or Workspace API v2 token.',
    steps: [
      { text: 'Open Monday.com and click your avatar in the bottom-left corner.' },
      {
        text: 'Choose Developers, then open My Access Tokens.',
        path: 'Avatar > Developers > My Access Tokens',
      },
      { text: 'Copy your API v2 token and paste it below.' },
    ],
    fallback:
      'If Developers is hidden under your profile menu, ask a Monday.com workspace administrator to enable developer token access for your role.',
    docsUrl: 'https://developer.monday.com/api-reference/docs/authentication',
    docsLabel: 'Monday.com API v2 authentication',
    syncs: 'Boards, items, and timelines',
  },
  ...(['givebutter', 'givebutter-crm'] as const).map((key): ConnectWalkthrough => ({
    key,
    issuance: 'self-serve',
    readOnlyHint:
      'In your Givebutter Dashboard, open Settings > Integrations > API to create an API key.',
    steps: [
      { text: 'Sign in to your Givebutter Dashboard as an administrator.' },
      {
        text: 'Open Settings in the left sidebar, then choose Integrations and select API.',
        path: 'Settings > Integrations > API',
      },
      { text: 'Click Create API Key, name it Mind Light, and copy the generated key.' },
      {
        text: 'Paste the key below to start automatic 15-minute sync of supporters, campaigns, and transactions.',
      },
    ],
    fallback:
      'Only Givebutter account administrators can view Settings > Integrations > API. If that tab is hidden, ask an admin to create a key or export supporters and transactions as CSVs.',
    docsUrl: 'https://docs.givebutter.com/reference/authentication',
    docsLabel: 'Givebutter API authentication',
    syncs: 'Supporters, campaigns, and transactions',
  })),
  ...[
    'donorbox|Account > API & Zapier|Open Account > API & Zapier and copy your email and read-only API key.|Enable API integration in Account settings first if prompted.|https://donorbox.zendesk.com/hc/en-us/articles/360020559631-Donorbox-API|Donorbox API|Donors, plans, and gifts',
    'ramp|Company > Settings > Developer|Open Company > Settings > Developer and issue a read-only token.|Ask a Ramp owner if the Developer tab is hidden.|https://docs.ramp.com/developer-api/v1/getting-started|Ramp API|Card spend, bills, and vendors',
    'brex|Settings > Developer|Open Settings > Developer and create a read-only token.|An admin must enable Developer tokens in Company Settings if off.|https://developer.brex.com/docs/authentication/|Brex tokens|Card spend and cash accounts',
    'zeffy|Settings > Integrations > API|Open Settings > Integrations and copy your read-only API key.|If only CSV exports appear, export donations as CSV for Phil.|https://support.zeffy.com/|Zeffy Help|Donors, gifts, and tickets',
    'submittable|More > Account > Settings > API|Open More > Account > Settings > API and copy a read-only key.|Applicant accounts lack API keys; export submissions CSV or PDF for Phil.|https://submittable.help/en/articles/904856-api-documentation|Submittable API|Grant submissions and awards',
    'eventbrite|Account Settings > Developer Links > API Keys|Open Account Settings > Developer Links > API Keys and copy your Private Token.|Copy the Private Token string rather than the OAuth secret.|https://www.eventbrite.com/platform/api#/introduction/authentication|Eventbrite API|Events, orders, and attendees',
    'mailerlite|Integrations > MailerLite API|Open Integrations > MailerLite API, generate a token, and copy it.|Tokens show once on creation; generate a new one if needed.|https://developers.mailerlite.com/docs/#mailerlite-api|MailerLite API|Subscribers and campaigns',
    'jotform|Settings > API|Open Avatar > Settings > API > Create New Key with Read Access.|Keep Permissions set to Read Access.|https://api.jotform.com/docs/#authentication|Jotform API|Forms and submissions',
  ].flatMap((line): ConnectWalkthrough[] => {
    const [keys, path, stepText, fallback, docsUrl, docsLabel, syncs] = line.split('|');
    return keys.split(',').map((key) => ({
      key,
      issuance: 'self-serve',
      readOnlyHint: stepText,
      steps: [
        { text: 'Sign in with an administrator account.' },
        { text: stepText, path },
        { text: 'Copy the read-only key and paste it below.' },
      ],
      fallback,
      docsUrl,
      docsLabel,
      syncs,
    }));
  }),
] as const;

const LEGACY_HINTS: Readonly<Record<string, string>> = {
  littlegreenlight: 'Open Settings > Integration Settings > LGL API for a read-only token.',
  bloomerang: 'Open User icon > Edit My User > API Key v2.0 for a read-only key.',
  donorperfect: 'Ask DonorPerfect Support for a key scoped to a read-only user.',
  kindful: 'Open Apps > Custom Apps to create a read-only token.',
  neoncrm: 'Open Settings > User Management and enable API Access on a read-only user.',
};

export const CONNECT_WALKTHROUGHS: readonly ConnectWalkthrough[] = WALKTHROUGHS.map((w) => ({
  ...w,
  readOnlyHint: w.readOnlyHint ?? LEGACY_HINTS[w.key],
}));

/** The walkthrough for a connector key, or null when none is written yet. */
export function walkthroughFor(key: string | null | undefined): ConnectWalkthrough | null {
  if (!key) return null;
  const normalized = key.trim().toLowerCase();
  const dashed = normalized.replace(/_/g, '-');
  return (
    CONNECT_WALKTHROUGHS.find((entry) => entry.key === normalized || entry.key === dashed) ?? null
  );
}
