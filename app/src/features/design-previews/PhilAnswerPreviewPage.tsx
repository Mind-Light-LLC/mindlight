import React, { useEffect } from 'react';
import { PhilChatMessages } from '@features/phil';
import { typography } from '@styles/tokens';
import {
  PHIL_ANSWER_FIXTURES,
  parsePhilAnswerState,
  type PhilAnswerState,
} from './philAnswerPreviewFixtures';

const TITLES: Record<PhilAnswerState, string> = {
  figure: 'A figure',
  table: 'A table',
  draft: 'A draft to approve',
  'no-access': 'No access',
  unknown: 'I don’t know',
};

const noop = () => {};

/**
 * Dev-only previews of Phil's five canonical answers (answer standard, 10/19):
 * `/__previews/phil-answers?state=figure|table|draft|no-access|unknown`.
 * Each renders one question and one finished answer through the real chat
 * messages, so the visual loop judges the answer anatomy itself, once, instead
 * of on any organization's thread. The route exists only in a dev build
 * (showcaseAndUtilityRoutes.tsx). Nothing here reads or writes data: no
 * organization id is passed, so no affordance can fetch or write.
 */
export default function PhilAnswerPreviewPage() {
  const state = parsePhilAnswerState(new URLSearchParams(window.location.search).get('state'));
  const fixture = PHIL_ANSWER_FIXTURES[state];
  const messages: unknown[] = [
    { role: 'user', content: fixture.question, id: `preview-${state}-q` },
    fixture.answer,
  ];

  // The theme contract's :root arm themes portals too, as DashboardFrame does.
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute('data-ml-scene');
    root.setAttribute('data-ml-scene', 'morning');
    return () => {
      if (previous === null) root.removeAttribute('data-ml-scene');
      else root.setAttribute('data-ml-scene', previous);
    };
  }, []);

  return (
    <div data-ml-scene="morning">
      <main
        data-scene-native="true"
        data-testid="phil-answer-preview"
        data-state={state}
        style={{
          minHeight: '100vh',
          padding: '2rem',
          background: 'var(--ml-color-bg-app)',
          color: 'var(--ml-color-text-primary)',
          fontFamily: typography.family,
        }}
      >
        <div style={{ maxWidth: '44rem', margin: '0 auto' }}>
          <h1
            style={{
              margin: '0 0 0.25rem',
              fontFamily: typography.serif,
              fontSize: typography['3xl'],
              fontWeight: typography.semibold,
            }}
          >
            {TITLES[state]}
          </h1>
          {/* UI-STATE-03: every value below is a fixture, and the page says so. */}
          <p
            data-sample="true"
            style={{
              margin: '0 0 1.5rem',
              fontSize: typography.sm,
              color: 'var(--ml-color-text-muted)',
            }}
          >
            Sample answer for Mind Light Demo Nonprofit: a template preview built from fixtures.
          </p>
          <PhilChatMessages
            messages={messages}
            setMessages={noop}
            setInput={noop}
            streamingIdx={-1}
            setStreamingIdx={noop}
            thinkingState={{ isActive: false }}
            nonprofitId={null}
            onExecuteUiAction={noop}
            onRewindFromMessage={undefined}
            onFocusInput={noop}
            onApplyLamPlan={undefined}
            onApplyCardActions={undefined}
            onNavigateFromCard={undefined}
          />
        </div>
      </main>
    </div>
  );
}
