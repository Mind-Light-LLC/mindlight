/**
 * The Grants door of the homepage workspace demo. Demo data for the same
 * fictional organization as Finance (demoData.ts); the frame says so on screen.
 */
import { BookOpen, ClipboardList, ShieldCheck } from 'lucide-react';

import type { DemoWorkspace } from './demoWorkspaceData';

export const GRANTS: DemoWorkspace = {
  id: 'grants',
  title: 'Grants',
  subtitle: "Every grant you're working, from first read to hearing back.",
  accent: { accent: '#9B59B6', ink: '#7e3f9c', soft: '#f5eefa', line: '#e0cfec' },
  tabs: [
    { id: 'pipeline', label: 'Pipeline', icon: ClipboardList },
    { id: 'library', label: 'Library', icon: BookOpen },
    { id: 'governance', label: 'Governance', icon: ShieldCheck },
  ],
  panels: {
    pipeline: [
      {
        kind: 'rows',
        title: 'Pipeline',
        meta: '$337,000 in play',
        rows: [
          {
            id: 'grant-cyf',
            name: 'City Youth Fund',
            detail: 'Phil drafted 4 of 6 sections from your program data',
            amount: '$200,000',
            pill: { label: 'Drafting', tone: 'amber' },
            action: { label: 'Review draft', done: 'Draft reviewed' },
          },
          {
            id: 'grant-rotary',
            name: 'Rotary District 5170',
            detail: 'Submitted Sep 4 · decision expected in November',
            amount: '$12,000',
            pill: { label: 'Submitted', tone: 'grey' },
          },
          {
            id: 'grant-kresge',
            name: 'Kresge Foundation',
            detail: 'Fit 82% · letter of inquiry due Oct 15',
            amount: '$75,000',
            pill: { label: 'Researching', tone: 'grey' },
            action: { label: 'Start LOI', done: 'LOI started' },
          },
          {
            id: 'grant-hff',
            name: 'Hernandez Family Foundation',
            detail: 'Installment 3 of 4 received · Q3 report due in 9 days',
            amount: '$50,000',
            pill: { label: 'Awarded', tone: 'green' },
          },
        ],
        summary:
          'Phil drafts from your own records and the funder guidance. Submitting is still yours.',
      },
    ],
    library: [
      {
        kind: 'rows',
        title: 'Documents',
        meta: 'Reused across every application',
        rows: [
          {
            id: 'lib-mission',
            name: 'Mission and history',
            detail: 'Current',
            pill: { label: 'Current', tone: 'green' },
          },
          {
            id: 'lib-board',
            name: 'Board list',
            detail: 'Updated in August',
            pill: { label: 'Current', tone: 'green' },
          },
          {
            id: 'lib-990',
            name: 'Form 990, FY25',
            detail: 'Filed',
            pill: { label: 'Current', tone: 'green' },
          },
          {
            id: 'lib-budget',
            name: 'Budget narrative',
            detail: 'Phil drafted it from Finance',
            pill: { label: 'Draft', tone: 'amber' },
            action: { label: 'Review', done: 'Reviewed' },
          },
        ],
      },
    ],
    governance: [
      {
        kind: 'rows',
        title: 'Reporting',
        meta: 'What each funder is owed',
        rows: [
          {
            id: 'gov-hfq3',
            name: 'Hernandez Q3 report',
            detail: 'Due in 9 days · Phil assembled it from program data',
            pill: { label: 'Due', tone: 'amber' },
            action: { label: 'Review report', done: 'Reviewed' },
          },
          {
            id: 'gov-cyf',
            name: 'City Youth Fund compliance',
            detail: 'Attestation current through March',
            pill: { label: 'Current', tone: 'green' },
          },
        ],
      },
    ],
  },
  staged: [
    {
      id: 'grant-cyf',
      title: 'City Youth Fund draft',
      detail: '4 of 6 sections drafted',
      approveLabel: 'Approve City Youth Fund draft',
    },
    {
      id: 'lib-budget',
      title: 'Budget narrative',
      detail: 'Drafted from Finance',
      approveLabel: 'Approve budget narrative',
    },
    {
      id: 'gov-hfq3',
      title: 'Hernandez Q3 report',
      detail: 'Assembled from program data',
      approveLabel: 'Approve Hernandez Q3 report',
    },
  ],
  lead: 'Phil drafted these from your own records and the funder guidance. Approval marks them reviewed; submitting is still yours.',
  emptyLead:
    'Everything staged is reviewed. Phil will stage the next draft as a deadline approaches.',
};
