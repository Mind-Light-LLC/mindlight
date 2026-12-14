/**
 * The Programs door of the homepage workspace demo. Demo data for the same
 * fictional organization as Finance (demoData.ts); the frame says so on screen.
 */
import { Layers, LayoutGrid, Megaphone, Users } from 'lucide-react';

import type { DemoWorkspace } from './demoWorkspaceData';

export const PROGRAMS: DemoWorkspace = {
  id: 'programs',
  title: 'Programs',
  subtitle: 'The work you deliver, and its public profile.',
  accent: { accent: '#059669', ink: '#047857', soft: '#ecfdf5', line: '#a7f3d0' },
  tabs: [
    { id: 'programs', label: 'Programs', icon: Layers },
    { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
    { id: 'beneficiaries', label: 'Beneficiaries', icon: Users },
    { id: 'portfolio', label: 'Portfolio', icon: LayoutGrid },
  ],
  panels: {
    programs: [
      {
        kind: 'cards',
        title: 'Workspaces',
        meta: '3 programs, each with its own workspace',
        cards: [
          {
            name: 'Youth housing',
            kind: 'Housing',
            figure: '48 enrolled',
            note: '3 intakes waiting',
            share: 42,
          },
          {
            name: 'Family stability',
            kind: 'Households',
            figure: '112 households',
            note: 'Budget 91% deployed',
            share: 31,
          },
          {
            name: 'Community care',
            kind: 'Weekly',
            figure: '26 volunteers',
            note: 'October routes mapped',
            share: 27,
          },
        ],
      },
    ],
    campaigns: [
      {
        kind: 'rows',
        title: 'Campaigns',
        meta: 'General and program-linked',
        rows: [
          {
            id: 'camp-benefit',
            name: 'Autumn benefit',
            detail: '$17,200 of $25,000 · 86 tickets',
            pill: { label: 'Live', tone: 'green' },
            action: { label: 'Review case', done: 'Case reviewed' },
          },
          {
            id: 'camp-yearend',
            name: 'Year-end appeal',
            detail: 'Quiet phase · Phil drafted the case for support',
            pill: { label: 'Draft', tone: 'amber' },
          },
        ],
      },
    ],
    beneficiaries: [
      {
        kind: 'rows',
        title: 'Enrolled',
        meta: '160 people · 3 intakes waiting',
        rows: [
          {
            id: 'intake-0412',
            name: 'Household 0412',
            detail: 'Youth housing · intake parsed from the form',
            pill: { label: 'Intake', tone: 'amber' },
            action: { label: 'Confirm intake', done: 'Enrolled' },
          },
          {
            id: 'intake-0415',
            name: 'Household 0415',
            detail: 'Youth housing · intake parsed from the form',
            pill: { label: 'Intake', tone: 'amber' },
            action: { label: 'Confirm intake', done: 'Enrolled' },
          },
          {
            id: 'intake-0419',
            name: 'Household 0419',
            detail: 'Family stability · intake parsed from the form',
            pill: { label: 'Intake', tone: 'amber' },
            action: { label: 'Confirm intake', done: 'Enrolled' },
          },
          {
            id: 'hh-0388',
            name: 'Household 0388',
            detail: 'Family stability · enrolled Aug 12',
            pill: { label: 'Enrolled', tone: 'green' },
          },
        ],
        summary:
          'Names stay out of the demo. In the product, every record is scoped to the program that serves it.',
      },
    ],
    portfolio: [
      {
        kind: 'stats',
        title: 'Portfolio',
        meta: 'This fiscal year',
        stats: [
          ['Programs', '3'],
          ['People served', '160'],
          ['Outcomes reported', '12 of 14'],
          ['Cost per household', '$1,880'],
        ],
      },
    ],
  },
  staged: [
    {
      id: 'intake-0412',
      title: 'Household 0412 intake',
      detail: 'Youth housing',
      approveLabel: 'Approve Household 0412 intake',
    },
    {
      id: 'intake-0415',
      title: 'Household 0415 intake',
      detail: 'Youth housing',
      approveLabel: 'Approve Household 0415 intake',
    },
    {
      id: 'intake-0419',
      title: 'Household 0419 intake',
      detail: 'Family stability',
      approveLabel: 'Approve Household 0419 intake',
    },
  ],
  lead: 'Phil parsed these intake forms into enrolments. Approval files them; a person still owns the record.',
  emptyLead: 'Every intake is filed. Phil will stage the next as forms arrive.',
};
