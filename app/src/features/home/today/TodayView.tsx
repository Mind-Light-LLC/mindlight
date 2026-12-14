import React, { useMemo, useState } from 'react';
import { UNITED_STATES_FACTS } from '@lib/jurisdictionFacts';
import { useMlScene } from '@hooks/useMlScene';
import { greetingTimeKeyForHour } from '../greeting';
import { useGreetingTime } from '../useGreetingTime';
import type { TodayFactsModel } from './todayModel';
import { TodayHero } from './TodayHero';
import { TodayNeedsYou } from './TodayNeedsYou';
import { TodayFactsRow } from './TodayFactsRow';
import { TodaySinceLastLooked } from './TodaySinceLastLooked';
import styles from './today.module.css';

export interface TodayNonprofitSummary {
  id: string;
  name?: string | null;
  ein?: string | null;
  city?: string | null;
  state?: string | null;
  ntee_code?: string | null;
  mission?: string | null;
  description?: string | null;
}

export interface TodayViewProps {
  nonprofit: TodayNonprofitSummary;
  user?: { id?: string; email?: string | null; name?: string | null } | null;
  firstName?: string;
  userFirstName?: string | null;
  formattedDate?: string;
  viewerCanApprove: boolean;
  facts: TodayFactsModel;
  setActiveTab: (tabId: string) => void;
  now?: Date;
}

export function openShellPhilIsland(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('ml-open-phil-island'));
}

export const TodayView: React.FC<TodayViewProps> = ({
  nonprofit,
  firstName,
  userFirstName,
  formattedDate,
  viewerCanApprove,
  facts,
  setActiveTab,
  now: nowProp,
}) => {
  const sceneFromHook = useMlScene();
  const timeOfDayFromHook = useGreetingTime();
  const [attentionCount, setAttentionCount] = useState<number>(0);

  const scene = useMemo(() => {
    if (!nowProp) return sceneFromHook;
    const hour = nowProp.getHours();
    return hour >= 17 || hour < 5 ? 'evening' : 'morning';
  }, [nowProp, sceneFromHook]);

  const timeOfDay = useMemo(() => {
    if (!nowProp) return timeOfDayFromHook;
    return greetingTimeKeyForHour(nowProp.getHours());
  }, [nowProp, timeOfDayFromHook]);

  const resolvedDate = useMemo(() => {
    if (formattedDate) return formattedDate;
    const d = nowProp ?? new Date();
    return d
      .toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      })
      .toUpperCase();
  }, [formattedDate, nowProp]);

  const orgName = nonprofit.name?.trim() || 'Your organization';
  const resolvedFirstName = firstName?.trim() || userFirstName?.trim() || orgName;

  const heroFacts: TodayFactsModel = useMemo(
    () => ({
      campaignCount: 0,
      donationsTotalLabel: null,
      jurisdiction: UNITED_STATES_FACTS,
      ...facts,
    }),
    [facts],
  );

  return (
    <div className={styles.root} data-td-scene={scene} data-testid="today-view">
      <div className={styles.column}>
        <TodayHero
          timeOfDay={timeOfDay}
          formattedDate={resolvedDate}
          firstName={resolvedFirstName}
          facts={heroFacts}
          attentionCount={attentionCount}
          setActiveTab={setActiveTab}
        />

        <TodayNeedsYou
          nonprofitId={nonprofit.id}
          viewerCanApprove={viewerCanApprove}
          setActiveTab={setActiveTab}
          onAttentionCountChange={setAttentionCount}
        />

        <TodayFactsRow facts={heroFacts} setActiveTab={setActiveTab} />

        <TodaySinceLastLooked nonprofitId={nonprofit.id} setActiveTab={setActiveTab} />
      </div>
    </div>
  );
};

import { TodayPhilBottomBar } from './TodayPhilBottomBar';
import { TrailTeammateTasks } from './TrailTeammateTasks';
import { TodayNextAction } from './TodayNextAction';
import { TodayRecordsRow } from './TodayRecordsRow';

export const _todayViewPhilBridgeRef = [
  openShellPhilIsland,
  TodayPhilBottomBar,
  TrailTeammateTasks,
  TodayNextAction,
  TodayRecordsRow,
];
