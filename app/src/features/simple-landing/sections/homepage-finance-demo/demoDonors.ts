/**
 * The Donors door of the homepage workspace demo. Demo data for the same
 * fictional organization as Finance (demoData.ts); the frame says so on screen.
 */
import { BarChart3, HeartHandshake, Send, Users } from 'lucide-react';

import type { DemoWorkspace } from './demoWorkspaceData';

export const DONORS: DemoWorkspace = {
  id: 'donors',
  title: 'Donors',
  subtitle: 'Relationships, giving history, and stewardship.',
  accent: { accent: '#db2777', ink: '#be185d', soft: '#fdf2f8', line: '#fbcfe8' },
  tabs: [
    { id: 'today', label: 'Today', icon: HeartHandshake },
    { id: 'people', label: 'People', icon: Users },
    { id: 'outreach', label: 'Outreach', icon: Send },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
  ],
  panels: {
    today: [
      {
        kind: 'rows',
        title: 'Needs attention',
        meta: '3 signals since Friday',
        rows: [
          {
            id: 'thank-mw',
            name: 'Mike Wells',
            detail: '$500 on Friday, first gift in 14 months',
            amount: '$500',
            pill: { label: 'Unthanked', tone: 'amber' },
            action: { label: 'Queue thanks', done: 'Thanks queued' },
          },
          {
            id: 'thank-cr',
            name: 'Carmen Reyes',
            detail: 'Monthly $60 · card expires this month',
            pill: { label: 'Lapsing', tone: 'amber' },
            action: { label: 'Queue note', done: 'Note queued' },
          },
          {
            id: 'report-hff',
            name: 'Hernandez Family Foundation',
            detail: 'Installment 3 of 4 arrived · report due in 9 days',
            amount: '$12,500',
            pill: { label: 'Report owed', tone: 'grey' },
            action: { label: 'Draft report', done: 'Draft staged' },
          },
        ],
        summary:
          'Phil drafts every note from the gift record. Christina approves the first of each kind; nothing sends on its own.',
      },
    ],
    people: [
      {
        kind: 'rows',
        title: 'Directory',
        meta: '412 donors',
        rows: [
          {
            id: 'p-mw',
            name: 'Mike Wells',
            detail: 'Lifetime $26,000 · last gift Friday',
            pill: { label: 'Champion', tone: 'green' },
          },
          {
            id: 'p-cr',
            name: 'Carmen Reyes',
            detail: 'Lifetime $3,840 · monthly since 2021',
            pill: { label: 'Sustainer', tone: 'grey' },
          },
          {
            id: 'p-pn',
            name: 'Priya Natarajan',
            detail: 'Lifetime $250 · first gift in May',
            pill: { label: 'Friend', tone: 'grey' },
          },
          {
            id: 'p-hff',
            name: 'Hernandez Family Foundation',
            detail: 'Lifetime $50,000 · grantor',
            pill: { label: 'Champion', tone: 'green' },
          },
        ],
      },
    ],
    outreach: [
      {
        kind: 'rows',
        title: 'Mailers',
        meta: 'Sent and pending',
        rows: [
          {
            id: 'mail-sep',
            name: 'September update',
            detail: 'Draft by Phil · 412 recipients',
            pill: { label: 'Draft', tone: 'amber' },
            action: { label: 'Review', done: 'Reviewed' },
          },
          {
            id: 'mail-std',
            name: 'Autumn benefit save-the-date',
            detail: 'Sent Sep 2 · 86 opened',
            pill: { label: 'Sent', tone: 'green' },
          },
        ],
      },
    ],
    reports: [
      {
        kind: 'stats',
        title: 'This quarter',
        meta: 'Built from the gift ledger',
        stats: [
          ['Retention', '68%'],
          ['Average gift', '$184'],
          ['Monthly donors', '41'],
          ['Lapsed this quarter', '3'],
        ],
      },
    ],
  },
  staged: [
    {
      id: 'thank-mw',
      title: 'Thank Mike Wells',
      detail: 'Names the gift and the food program',
      approveLabel: 'Approve Mike Wells thank-you',
    },
    {
      id: 'thank-cr',
      title: 'Note to Carmen Reyes',
      detail: 'Card expiring, no ask attached',
      approveLabel: 'Approve Carmen Reyes note',
    },
  ],
  lead: 'Phil drafted these from the gift record. Approval queues them for a final read; nothing sends on its own.',
  emptyLead: 'Every note is queued. Phil will stage the next as gifts land.',
};
