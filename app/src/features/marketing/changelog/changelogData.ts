export type ChangelogCategory = 'Product Releases' | 'Site Improvements' | 'Bug Fixes';

export interface ChangelogItem {
  title: string;
  description: string;
}

export interface ChangelogRelease {
  version: string;
  dateLabel: string;
  dateValue: string;
  title: string;
  summary: string;
  categories: {
    category: ChangelogCategory;
    items: ChangelogItem[];
  }[];
}

export const ALL_CATEGORIES: ChangelogCategory[] = [
  'Product Releases',
  'Site Improvements',
  'Bug Fixes',
];

// Newest release first: the page renders this array in order.
export const CHANGELOG_RELEASES: ChangelogRelease[] = [
  {
    version: '1.1.0',
    dateLabel: 'August 4, 2026',
    dateValue: '08/04/2026',
    title: 'Programs and Workspaces',
    summary:
      'The first release since launch. Work now lives where it belongs: every program gets its own workspace, the surfaces around it got quieter, and the assistant is answering again.',
    categories: [
      {
        category: 'Product Releases',
        items: [
          {
            title: 'Program Workspaces',
            description:
              'Each program now has a workspace of its own, holding its outcomes, budget, forms, funding, and records in one place rather than scattered across shared lists.',
          },
          {
            title: 'Campaigns Linked to Programs',
            description:
              'A campaign can name the program it funds, so the team delivering the work can see what is paying for it.',
          },
          {
            title: 'Events and Video Production',
            description:
              'Added dedicated workspaces for running events and for tracking video production work through to delivery.',
          },
        ],
      },
      {
        category: 'Site Improvements',
        items: [
          {
            title: 'Simpler Navigation',
            description:
              'Cut the number of places to click. Sections that only ever asked you to pick a program now live inside the program itself.',
          },
          {
            title: 'Clearer Surfaces',
            description:
              'Buttons and panels share one glass material with consistent motion, and hovering almost anything now explains what it is.',
          },
        ],
      },
      {
        category: 'Bug Fixes',
        items: [
          {
            title: 'Assistant Reliability',
            description:
              'Phil was declining to answer on harder questions. It answers again, and the cause is now recorded rather than silent.',
          },
          {
            title: 'Dark Mode Contrast',
            description:
              'Fixed labels that were unreadable against dark backgrounds, and text that disappeared on translucent panels.',
          },
        ],
      },
    ],
  },
  {
    version: '1.0.0',
    dateLabel: 'June 19, 2026',
    dateValue: '06/19/2026',
    title: 'Public Launch',
    summary:
      'Mind Light goes public. The platform comes online as one operating surface for nonprofits, bringing discovery, funding, storytelling, and day to day operations into a single place.',
    categories: [
      {
        category: 'Product Releases',
        items: [
          {
            title: 'Mind Light Platform',
            description:
              'Activated the full platform as one unified operating surface, replacing stacked nested navigation with a single command center.',
          },
          {
            title: 'Discovery Map',
            description:
              'Launched the interactive 3D discovery map for exploring nonprofits and local opportunities across the globe.',
          },
          {
            title: 'Spatial Grant Discovery',
            description:
              'Shipped spatial grant discovery for faster, location-aware funding matches.',
          },
          {
            title: 'Financial Pipeline',
            description:
              'Activated the financial pipeline for zero-platform-fee donation processing.',
          },
          {
            title: 'Phil Intelligence',
            description:
              'Brought Phil online for grant discovery, storytelling, and workflow reasoning across the platform.',
          },
        ],
      },
      {
        category: 'Site Improvements',
        items: [
          {
            title: 'Brand Kit',
            description:
              'Published the public brand kit with the live motion system, light and dark themes, and logo usage guidance.',
          },
          {
            title: 'About Page',
            description:
              'Added a founder letter and an interactive walk through the history of philanthropy.',
          },
          {
            title: 'Changelog Page',
            description: 'Added this public changelog to track every release going forward.',
          },
        ],
      },
    ],
  },
];
