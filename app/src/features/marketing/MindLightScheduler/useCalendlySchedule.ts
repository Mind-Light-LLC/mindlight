import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CalendlyBookingReceipt, CalendlyEventSummary } from '@api';
import {
  invalidateScheduleAvailability,
  loadHydratedSchedulePage,
  loadSchedulingApi,
  readCachedSchedulePage,
  type HydratedSchedulePage,
} from './schedulerAvailabilityCache';
import {
  detectVisitorTimeZone,
  formatSlotInZone,
  groupSlotsByDay,
  schedulerPage,
} from './schedulerTime';
import type { SchedulerDayGroup, SchedulerStatus } from './schedulerTypes';

export { detectVisitorTimeZone, formatSlotInZone, groupSlotsByDay };

/* eslint-disable no-restricted-syntax -- load email domain module directly on demand so production builds never pull the full @api barrel. */
const loadEmailApi = async () => (await import('@api/domains/email')).emailApi;
/* eslint-enable no-restricted-syntax */

const FALLBACK_SUBMIT_ERROR = 'Could not confirm your meeting right now. Please try again.';

export function useCalendlySchedule(calendlyUrl: string) {
  const visitorTz = useMemo(() => detectVisitorTimeZone(), []);
  const initialCached = useMemo(
    () =>
      readCachedSchedulePage({
        calendlyUrl,
        timeZone: visitorTz.timeZone,
        windowOffsetDays: 0,
      }),
    [calendlyUrl, visitorTz.timeZone],
  );

  const [windowOffsetDays, setWindowOffsetDays] = useState(0);
  const [reloadCount, setReloadCount] = useState(0);
  const [status, setStatus] = useState<SchedulerStatus>(() =>
    initialCached ? (initialCached.days.length === 0 ? 'empty' : 'ready') : 'loading',
  );
  const [eventSummary, setEventSummary] = useState<CalendlyEventSummary | null>(
    () => initialCached?.eventSummary ?? null,
  );
  const [days, setDays] = useState<SchedulerDayGroup[]>(() => initialCached?.days ?? []);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(
    () => initialCached?.days[0]?.dateKey ?? null,
  );
  const [selectedStartTime, setSelectedStartTime] = useState<string | null>(
    () => initialCached?.days[0]?.slots[0]?.startTime ?? null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<CalendlyBookingReceipt | null>(null);
  const [usingClientFallback, setUsingClientFallback] = useState(
    () => initialCached?.usingClientFallback ?? false,
  );

  const hydratedMountKeyRef = useRef<string | null>(
    initialCached ? `${calendlyUrl}|${visitorTz.timeZone}|0|0` : null,
  );
  const lastReloadRef = useRef(0);

  const page = useMemo(
    // reloadCount intentionally refreshes the window anchor on manual retry
    () => schedulerPage(Date.now() + reloadCount * 0, visitorTz.timeZone, windowOffsetDays),
    [visitorTz.timeZone, windowOffsetDays, reloadCount],
  );

  useEffect(() => {
    const currentKey = `${calendlyUrl}|${visitorTz.timeZone}|${windowOffsetDays}|${reloadCount}`;
    if (hydratedMountKeyRef.current === currentKey) {
      hydratedMountKeyRef.current = null;
      return undefined;
    }
    hydratedMountKeyRef.current = null;

    if (reloadCount !== lastReloadRef.current) {
      lastReloadRef.current = reloadCount;
      invalidateScheduleAvailability(calendlyUrl);
    }

    const applyHydrated = (hydrated: HydratedSchedulePage) => {
      setUsingClientFallback(hydrated.usingClientFallback);
      if (hydrated.eventSummary) setEventSummary(hydrated.eventSummary);
      setDays(hydrated.days);
      if (hydrated.days.length === 0) {
        setSelectedDateKey(null);
        setSelectedStartTime(null);
        setStatus('empty');
        return;
      }
      setSelectedDateKey(hydrated.days[0].dateKey);
      setSelectedStartTime(hydrated.days[0].slots[0]?.startTime ?? null);
      setStatus('ready');
    };

    setSubmitError(null);

    const cached = readCachedSchedulePage({
      calendlyUrl,
      timeZone: visitorTz.timeZone,
      windowOffsetDays,
    });
    if (cached) {
      applyHydrated(cached);
      return undefined;
    }

    let cancelled = false;
    setStatus('loading');

    void loadHydratedSchedulePage({
      calendlyUrl,
      timeZone: visitorTz.timeZone,
      windowOffsetDays,
    })
      .then((hydrated) => {
        if (cancelled) return;
        applyHydrated(hydrated);
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [calendlyUrl, reloadCount, visitorTz.timeZone, windowOffsetDays]);

  const activeDay = useMemo(
    () => days.find((d) => d.dateKey === selectedDateKey) ?? days[0] ?? null,
    [days, selectedDateKey],
  );

  const selectedSlot = useMemo(
    () =>
      activeDay?.slots.find((s) => s.startTime === selectedStartTime) ??
      activeDay?.slots[0] ??
      null,
    [activeDay, selectedStartTime],
  );

  const selectDay = useCallback(
    (dateKey: string) => {
      setSelectedDateKey(dateKey);
      setSelectedStartTime(days.find((d) => d.dateKey === dateKey)?.slots[0]?.startTime ?? null);
      setSubmitError(null);
    },
    [days],
  );

  const selectSlot = useCallback((startTime: string) => {
    setSelectedStartTime(startTime);
    setSubmitError(null);
  }, []);

  const stepWeek = useCallback((deltaDays: number) => {
    setWindowOffsetDays((prev) => Math.max(0, Math.min(28, prev + deltaDays)));
  }, []);

  const retry = useCallback(() => {
    setReloadCount((prev) => prev + 1);
  }, []);

  const bookSelectedSlot = useCallback(
    async (details: { name: string; email: string; organization?: string; notes?: string }) => {
      if (!selectedSlot) return;
      setSubmitting(true);
      setSubmitError(null);

      let bookRes: Awaited<ReturnType<Awaited<ReturnType<typeof loadSchedulingApi>>['bookSlot']>>;
      try {
        const schedulingApi = await loadSchedulingApi();
        bookRes = await schedulingApi.bookSlot({
          calendlyUrl,
          startTime: selectedSlot.startTime,
          name: details.name,
          email: details.email,
          timezone: visitorTz.timeZone,
          organization: details.organization,
          notes: details.notes,
        });
      } catch {
        bookRes = {
          ok: false,
          configured: !usingClientFallback,
          reason: 'transport_error',
          error: FALLBACK_SUBMIT_ERROR,
        };
      }

      if (bookRes.ok && bookRes.booking) {
        invalidateScheduleAvailability(calendlyUrl);
        setSubmitting(false);
        setReceipt(bookRes.booking);
        setStatus('confirmed');
        return;
      }

      if (!bookRes.configured || (usingClientFallback && bookRes.reason === 'transport_error')) {
        try {
          const emailApi = await loadEmailApi();
          const formatted = formatSlotInZone(selectedSlot.startTime, visitorTz.timeZone);
          const ptFormatted = formatSlotInZone(selectedSlot.startTime, 'America/Los_Angeles');
          const startMs = Date.parse(selectedSlot.startTime);
          const durationMinutes = eventSummary?.durationMinutes ?? 30;
          const endTime = new Date(startMs + durationMinutes * 60_000).toISOString();
          const eventName = eventSummary?.name ?? 'Mind Light Discovery Call';
          const locationLabel = eventSummary?.locationLabel ?? 'Video call';

          const messageLines = [
            `Requested meeting: ${eventName} (${durationMinutes} min · ${locationLabel})`,
            `Selected time (${visitorTz.shortLabel}): ${formatted.fullDateLabel} at ${formatted.timeLabel}`,
            `Selected time (PT): ${ptFormatted.fullDateLabel} at ${ptFormatted.timeLabel}`,
            `ISO start: ${selectedSlot.startTime}`,
            details.organization ? `Organization: ${details.organization}` : '',
            details.notes ? `Notes: ${details.notes}` : '',
          ].filter(Boolean);

          const inquiryRes = await emailApi.sendContactInquiry({
            name: details.name,
            email: details.email,
            organization: details.organization || undefined,
            subject: `Meeting request: ${formatted.fullDateLabel} at ${formatted.timeLabel} (${visitorTz.shortLabel})`,
            message: messageLines.join('\n'),
          });

          if (
            inquiryRes &&
            typeof inquiryRes === 'object' &&
            'error' in inquiryRes &&
            inquiryRes.error
          ) {
            setSubmitting(false);
            setSubmitError(FALLBACK_SUBMIT_ERROR);
            return;
          }

          invalidateScheduleAvailability(calendlyUrl);
          setSubmitting(false);
          setReceipt({
            uri: `mindlight://booking/${startMs}`,
            startTime: selectedSlot.startTime,
            endTime,
            cancelUrl: null,
            rescheduleUrl: null,
            status: 'active',
            eventName,
            durationMinutes,
            locationLabel,
          });
          setStatus('confirmed');
          return;
        } catch {
          setSubmitting(false);
          setSubmitError(FALLBACK_SUBMIT_ERROR);
          return;
        }
      }

      setSubmitting(false);
      setSubmitError(bookRes.error || 'Could not confirm that slot. Please pick another time.');
    },
    [
      calendlyUrl,
      eventSummary,
      selectedSlot,
      usingClientFallback,
      visitorTz.shortLabel,
      visitorTz.timeZone,
    ],
  );

  return {
    status,
    timeZone: visitorTz.timeZone,
    timeZoneShort: visitorTz.shortLabel,
    windowOffsetDays,
    rangeLabel: page.label,
    eventSummary,
    days,
    activeDay,
    selectedSlot,
    submitting,
    submitError,
    receipt,
    selectDay,
    selectSlot,
    stepWeek,
    retry,
    bookSelectedSlot,
  };
}
