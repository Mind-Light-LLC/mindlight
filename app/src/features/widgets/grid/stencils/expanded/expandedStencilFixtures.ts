/**
 * Fixture models for the seven expanded stencils: a normal set and a worst-case stress set
 * (72-character organization names, $12,450,000 figures, 8% Gantt bars). Tests and the
 * zero-bubble-overrun gate draw both; Wave 2 cells can read them as worked examples.
 */
import { STRESS_MONEY, STRESS_ORG_NAME, ganttLanes, pyramidTiers } from './expandedChartFixtures';
import type { ExpandedStencilModels, ExpandedStencilHandlers } from './expandedTypes';

export { STRESS_MONEY, STRESS_ORG_NAME, ganttLanes, pyramidTiers };

const lens = {
  chips: [
    { id: 'all', label: 'All funds' },
    { id: 'restricted', label: 'Restricted' },
    { id: 'unrestricted', label: 'Unrestricted' },
  ],
  activeId: 'all',
};

export function expandedFixtures(
  stress = false,
  handlers?: ExpandedStencilHandlers,
): ExpandedStencilModels {
  const name = stress ? STRESS_ORG_NAME : 'Sunrise Pantry';
  const money = stress ? STRESS_MONEY : '$4,200';
  const base = { handlers, lens, zeroLine: 'Nothing here yet.' };
  return {
    'graph-explorer': {
      ...base,
      headline: stress ? STRESS_MONEY : '$148,400',
      headlineDelta: '+12% vs last year',
      statusPill: '3 waiting',
      graph: {
        kind: 'gantt',
        lanes: ganttLanes(stress),
        axis: ['Jan', 'Jun', 'Dec'],
        todayPct: 38,
      },
      callout: {
        eyebrow: stress ? `${STRESS_ORG_NAME} restricted funds` : 'Restricted funds',
        value: stress ? STRESS_MONEY : '$92,000',
        note: stress
          ? `${STRESS_ORG_NAME} must spend the remaining restricted balance before the grant period closes, or return it to the funder with a variance report.`
          : 'Spend before June 30 or report a variance to the funder.',
      },
      metrics: [
        { label: 'Awarded', value: stress ? STRESS_MONEY : '$310,000', delta: '+4' },
        { label: 'Spent', value: '$218,000' },
        { label: 'Reports due', value: '2' },
      ],
    },
    'creator-studio': {
      ...base,
      fields: [
        {
          id: 'audience',
          label: 'Audience',
          options: [
            { id: 'donors', label: 'Donors' },
            {
              id: 'volunteers',
              label: stress ? 'Volunteers and community partners' : 'Volunteers',
            },
          ],
          activeId: 'donors',
        },
        {
          id: 'tone',
          label: 'Tone',
          options: [
            { id: 'warm', label: 'Warm' },
            { id: 'formal', label: 'Formal' },
          ],
          activeId: 'warm',
        },
      ],
      preview: {
        tag: 'Spring appeal',
        title: stress ? `${STRESS_ORG_NAME} spring appeal` : 'Feed a family this spring',
        subtitle: 'Every $50 fills a pantry box for a week.',
        facts: [
          { label: 'Goal', value: stress ? STRESS_MONEY : '$25,000' },
          { label: 'Send date', value: 'Apr 2' },
        ],
      },
      actions: [
        { id: 'stage', label: 'Save draft', tone: 'quiet' },
        {
          id: 'publish',
          label: 'Send to donors',
          tone: 'primary',
          confirm: { prompt: 'Send this appeal to 412 donors?', confirmLabel: 'Send now' },
        },
      ],
    },
    'calendar-matrix': {
      ...base,
      columns: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((day, i) => ({
        id: `d${i}`,
        dayLabel: day,
        dateLabel: String(10 + i),
        today: i === 2,
        events:
          i === 4
            ? []
            : [
                {
                  id: `e${i}`,
                  time: '9:00',
                  title: i === 1 ? name : 'Board check-in',
                  tag: 'Board',
                  accent: i === 2,
                },
              ],
      })),
      summary: '4 events this week, 1 needs a volunteer lead.',
    },
    'kanban-board': {
      ...base,
      lanes: [
        {
          id: 'prospect',
          title: 'Prospect',
          totalLabel: '$42K',
          cards: [
            {
              id: 'k1',
              title: name,
              subtitle: 'Program officer intro',
              amount: money,
              tag: 'Foundation',
            },
          ],
        },
        {
          id: 'ask',
          title: 'Ask made',
          totalLabel: stress ? STRESS_MONEY : '$90K',
          active: true,
          cards: [
            {
              id: 'k2',
              title: 'Wells Fargo Foundation',
              subtitle: 'Decision in May',
              amount: '$50K',
              tag: 'Corporate',
            },
          ],
        },
        { id: 'won', title: 'Won', totalLabel: '$18K', cards: [] },
      ],
    },
    'media-gallery': {
      ...base,
      items: [
        {
          id: 'm1',
          eyebrow: 'Event',
          title: name,
          meta: 'Apr 12, 6 PM',
          metric: '84 RSVPs',
          action: { id: 'open', label: 'Open event', tone: 'outline' },
        },
        {
          id: 'm2',
          eyebrow: 'Campaign',
          title: 'Spring appeal',
          meta: 'Draft',
          metric: money,
          action: { id: 'open', label: 'Open campaign', tone: 'outline' },
        },
      ],
    },
    'dossier-split': {
      ...base,
      listTitle: 'Your chats',
      items: [
        { id: 'c1', title: name, sub: 'Web chat, 2h ago', badge: 'Web' },
        { id: 'c2', title: 'Board packet question', sub: 'SMS, yesterday', badge: 'SMS' },
      ],
      selectedId: 'c1',
      detail: {
        eyebrow: 'Web chat',
        title: name,
        subtitle: 'Asked about restricted grant balances.',
        pairs: [
          { label: 'Started', value: 'Today 9:14' },
          { label: 'Balance cited', value: money },
        ],
        chat: {
          userMessage: 'How much restricted money is left on the pantry grant?',
          userMeta: 'Maria, 9:14',
          philMessage: `There is ${money} left, due to be spent by June 30.`,
          citations: ['Grant ledger', stress ? 'Award letter from the county' : 'Award letter'],
        },
        actions: [{ id: 'reply', label: 'Reply', tone: 'primary' }],
      },
    },
    'action-queue': {
      ...base,
      kpis: [
        { label: 'Waiting', value: '3' },
        { label: 'Total', value: stress ? STRESS_MONEY : '$11,400' },
        { label: 'Oldest', value: '4 days' },
      ],
      rows: [
        {
          id: 'r1',
          primary: name,
          secondary: 'Pantry restock invoice',
          chip: 'Restricted',
          amount: money,
          amountSub: 'Due Fri',
          handoffNote: stress ? 'Second approver required' : undefined,
          actions: [
            { id: 'hold', label: 'Hold', tone: 'quiet' },
            {
              id: 'approve',
              label: 'Approve payment',
              tone: 'primary',
              confirm: { prompt: `Send ${money} to ${name}?`, confirmLabel: 'Approve' },
            },
          ],
        },
        {
          id: 'r2',
          primary: 'City utilities',
          secondary: 'March bill',
          chip: 'Operating',
          amount: '$1,240',
          actions: [{ id: 'done', label: 'Approved', tone: 'done' }],
        },
      ],
    },
  };
}
