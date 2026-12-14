/**
 * The Deadlines card, the page's primary (pages.md: 1x1 to 4x2, default 2x2; access.md:
 * the grants group). Declares the `calendar` closed stencil and the `calendar-matrix`
 * expanded stencil. Borrowed by Home and Programs.
 */
import { CalendarClock } from 'lucide-react';
import { cardSize, defineCard, emptyCardState, tabDoor } from '@features/widgets';
import type { CalendarModel, CardModule, CardState, StencilView } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { useDeadlinesExpandedModel } from './deadlinesExpanded';
import { deadlinesCalendarModel, deadlinesFace } from './faceModels';

const s = cardSize;

export const deadlinesDefinition = defineCard({
  key: 'deadlines',
  title: 'Deadlines',
  page: 'grants',
  group: 'grants',
  size: {
    min: s(1, 1),
    max: s(4, 2),
    presets: [s(1, 1), s(2, 1), s(1, 2), s(2, 2), s(4, 2)],
    defaultSize: s(2, 2),
  },
});

function useDeadlinesState(): CardState {
  const data = useGrantsPageData();
  const face = deadlinesFace(data, '1x1');
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'failed') return { status: 'error', retry: data.retry };
  if (face.state === 'empty') {
    return emptyCardState(
      {
        title: 'No open deadlines',
        message: 'Open applications and the dates they are due show up here.',
        action: tabDoor('grants:draft', 'Start an application'),
      },
      face.sentence,
    );
  }
  return { status: 'ready' };
}

function useDeadlinesCalendar(view: StencilView): CalendarModel {
  return deadlinesCalendarModel(useGrantsPageData(), view);
}

export const deadlinesCard: CardModule = {
  card: deadlinesDefinition,
  icon: CalendarClock,
  popup: {
    size: 'wide',
    sentence: 'Every open application with a date still to meet, nearest first.',
    source: 'From each application and its grant listing, as recorded on the Grants page.',
  },
  useCardState: useDeadlinesState,
  stencil: { kind: 'calendar', useModel: useDeadlinesCalendar },
  expanded: { kind: 'calendar-matrix', shape: 'wide', useModel: useDeadlinesExpandedModel },
};
