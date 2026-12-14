/**
 * Sample models for the stencil gallery: figure, goal, setup, checklist and pipeline.
 * Every name, date and amount is a sample, not an organization's data. Each stencil has
 * a `ready` model and a `zero` model, where its total is a confirmed zero.
 */
import { ListChecks, Rocket, Target, Wallet, Workflow } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { CardPage, StencilKind, StencilModels } from '@features/widgets';

/** One stencil's gallery card: its title, page and icon, and its two models. */
export interface StencilSample<K extends StencilKind> {
  readonly title: string;
  readonly page: CardPage;
  readonly icon: LucideIcon;
  /** What the stencil is for, in one line. */
  readonly purpose: string;
  readonly ready: StencilModels[K];
  readonly zero: StencilModels[K];
}

const noop = () => undefined;

export const FIGURE_SAMPLE: StencilSample<'figure'> = {
  title: 'Cash on hand',
  page: 'finances',
  icon: Wallet,
  purpose: 'One number, its unit, one status chip and one line.',
  ready: {
    value: { display: '$48,200' },
    status: { label: 'On track', tone: 'ok' },
    line: 'Across 3 accounts, as of this morning.',
    action: { label: 'See accounts' },
  },
  zero: {
    value: { display: '$0', zero: true },
    status: { label: 'Nothing held', tone: 'quiet' },
    line: 'No money is held in a connected account.',
    action: { label: 'See accounts' },
  },
};

export const GOAL_SAMPLE: StencilSample<'goal'> = {
  title: 'Raised',
  page: 'campaigns',
  icon: Target,
  purpose: 'A ring of progress against a target.',
  ready: {
    value: { display: '$84,500' },
    target: 'of $120,000',
    pct: 70,
    line: 'Ends March 31.',
    status: { label: 'On pace', tone: 'ok' },
    action: { label: 'See gifts' },
  },
  zero: {
    value: { display: '$0', zero: true },
    target: 'of $120,000',
    pct: 0,
    line: 'No gifts yet. The campaign opens January 5.',
  },
};

export const SETUP_SAMPLE: StencilSample<'setup'> = {
  title: 'Programs',
  page: 'programs',
  icon: Rocket,
  purpose: 'A card whose job is to start something, with the one solid button.',
  ready: {
    title: 'Start your first program',
    message: 'Pick a template and Phil fills in the first steps for you to check.',
    start: { label: 'Start a program', run: noop },
    steps: [
      { label: 'Name the program', done: true },
      { label: 'Say who it serves', done: false },
      { label: 'Set the first goal', done: false },
    ],
  },
  zero: {
    title: 'Start your first program',
    message: 'Pick a template and Phil fills in the first steps for you to check.',
    start: { label: 'Start a program', run: noop },
  },
};

export const CHECKLIST_SAMPLE: StencilSample<'checklist'> = {
  title: 'Launch steps',
  page: 'programs',
  icon: ListChecks,
  purpose: 'Progress, then the items: blocked and due first, done last.',
  ready: {
    done: 3,
    total: 7,
    items: [
      { id: 'chk-1', title: 'Name a program lead', state: 'done' },
      {
        id: 'chk-2',
        title: 'Upload the board list',
        detail: 'Waiting on the secretary',
        state: 'blocked',
      },
      { id: 'chk-3', title: 'Sign the fiscal policy', state: 'due', due: 'Fri 11' },
      { id: 'chk-4', title: 'Add the program budget', state: 'todo' },
      { id: 'chk-5', title: 'Describe who it serves', state: 'todo' },
      { id: 'chk-6', title: 'Pick the intake form', state: 'done' },
      { id: 'chk-7', title: 'Set the first goal', state: 'done' },
    ],
    zeroLine: 'There is nothing to check off yet.',
    action: { label: 'Open the steps' },
  },
  zero: { done: 0, total: 0, items: [], zeroLine: 'There is nothing to check off yet.' },
};

const STAGES = [
  { id: 'identify', label: 'Identify' },
  { id: 'cultivate', label: 'Cultivate' },
  { id: 'ask', label: 'Ask' },
  { id: 'pledged', label: 'Pledged' },
];
const STAGE_COUNTS = [8, 5, 3, 2];
const STAGE_AMOUNTS = ['$64K', '$41K', '$30K', '$18K'];

export const PIPELINE_SAMPLE: StencilSample<'pipeline'> = {
  title: 'Asks in progress',
  page: 'donors',
  icon: Workflow,
  purpose: 'Stages with their counts and amounts. Each stage opens its list.',
  ready: {
    stages: STAGES.map((stage, idx) => ({
      ...stage,
      count: STAGE_COUNTS[idx] ?? 0,
      amount: STAGE_AMOUNTS[idx],
    })),
    line: '$153K in 18 asks',
    zeroLine: 'No asks are in progress.',
    action: { label: 'Open the pipeline' },
  },
  zero: {
    stages: STAGES.map((stage) => ({ ...stage, count: 0 })),
    line: 'No asks yet',
    zeroLine: 'No asks are in progress.',
  },
};
