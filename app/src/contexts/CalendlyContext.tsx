/**
 * @module CalendlyContext
 *
 * Global scheduling modal using the native frosted glassmorphic MindLightScheduler
 * inside the shared Modal primitive.
 * Any component can trigger or pre-warm the booking modal via useCalendly().
 */
import React, {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { Modal } from '@components/ui/Modal';

const CALENDLY_URL = 'https://calendly.com/dishant-mindlight/30min';
const SKELETON_STEPS = ['1. Choose a day', '2. Pick a time', '3. Your details'] as const;
const IDLE_WARMUP_TIMEOUT_MS = 1500;
const FALLBACK_WARMUP_DELAY_MS = 600;

interface AuthSessionSnapshot {
  user?: {
    email?: string | null;
    user_metadata?: Record<string, unknown> | null;
  } | null;
}

type SchedulerBridgeComponent = React.FC<{ onClose: () => void }>;
type MarketingModule = typeof import('@features/marketing');

let ResolvedSchedulerBridge: SchedulerBridgeComponent | null = null;
let schedulerBridgePromise: Promise<{ default: SchedulerBridgeComponent }> | null = null;
let marketingModulePromise: Promise<MarketingModule> | null = null;

/* eslint-disable no-restricted-syntax -- split MindLightScheduler and session prefill out of shared useCalendly callers until warmed or opened. */
function loadMarketingModule(): Promise<MarketingModule> {
  if (!marketingModulePromise) {
    marketingModulePromise = import('@features/marketing').catch((err) => {
      marketingModulePromise = null;
      throw err;
    });
  }
  return marketingModulePromise;
}

async function buildAuthedSchedulerBridge(): Promise<{ default: SchedulerBridgeComponent }> {
  const [marketingMod, authMod, profileMod] = await Promise.all([
    loadMarketingModule(),
    import('./AuthContext'),
    import('./UserProfileContext'),
  ]);
  const Scheduler = marketingMod.MindLightScheduler;

  const AuthedSchedulerBridge: SchedulerBridgeComponent = ({ onClose }) => {
    const auth = authMod.useAuthSession() as AuthSessionSnapshot;
    const { profile } = profileMod.useProfile();

    const profileFullName = typeof profile?.full_name === 'string' ? profile.full_name.trim() : '';
    const metaFullName =
      typeof auth.user?.user_metadata?.full_name === 'string'
        ? auth.user.user_metadata.full_name.trim()
        : '';
    const metaName =
      typeof auth.user?.user_metadata?.name === 'string' ? auth.user.user_metadata.name.trim() : '';
    const defaultName = profileFullName || metaFullName || metaName;

    const authEmail = typeof auth.user?.email === 'string' ? auth.user.email.trim() : '';
    const profileEmail = typeof profile?.email === 'string' ? profile.email.trim() : '';
    const defaultEmail = authEmail || profileEmail;

    return (
      <Scheduler
        calendlyUrl={CALENDLY_URL}
        tone="night"
        hideHeader
        defaultName={defaultName}
        defaultEmail={defaultEmail}
        onClose={onClose}
        iframeTitle="Mind Light Discovery Call Scheduling"
      />
    );
  };

  ResolvedSchedulerBridge = AuthedSchedulerBridge;
  return { default: AuthedSchedulerBridge };
}

function loadAuthedSchedulerBridge(): Promise<{ default: SchedulerBridgeComponent }> {
  if (!schedulerBridgePromise) {
    schedulerBridgePromise = buildAuthedSchedulerBridge().catch((err) => {
      schedulerBridgePromise = null;
      throw err;
    });
  }
  return schedulerBridgePromise;
}

let LazyAuthedMindLightScheduler = lazy(loadAuthedSchedulerBridge);

async function prefetchMarketingAvailability(): Promise<void> {
  try {
    const marketingMod = await loadMarketingModule();
    await marketingMod.prefetchScheduleAvailability?.(CALENDLY_URL);
  } catch {
    // Best-effort background warmup; openCalendly still falls back cleanly.
  }
}

function warmCalendlyScheduler(): void {
  void loadAuthedSchedulerBridge().catch(() => undefined);
  void prefetchMarketingAvailability();
}

export function resetCalendlyPreloadForTests(): void {
  ResolvedSchedulerBridge = null;
  schedulerBridgePromise = null;
  marketingModulePromise = null;
  LazyAuthedMindLightScheduler = lazy(loadAuthedSchedulerBridge);
}
/* eslint-enable no-restricted-syntax */

export interface CalendlyContextValue {
  openCalendly: () => void;
  closeCalendly: () => void;
  prefetchCalendly?: () => void;
  isOpen: boolean;
}

export interface CalendlyProviderProps {
  children: React.ReactNode;
  warmOnIdle?: boolean;
}

const CalendlyContext = createContext<CalendlyContextValue | null>(null);

const SchedulerSuspenseSkeleton: React.FC = () => (
  <div
    role="status"
    aria-busy="true"
    aria-label="Loading meeting scheduler"
    style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
      gap: '12px',
      padding: '18px 20px',
      minHeight: '220px',
      background: 'linear-gradient(180deg, rgba(22, 42, 82, 0.55), rgba(11, 24, 52, 0.72))',
      borderRadius: '14px',
      border: '1px solid rgba(255, 255, 255, 0.1)',
    }}
  >
    {SKELETON_STEPS.map((step) => (
      <div key={step} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <span
          style={{
            fontSize: '0.73rem',
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.07em',
            color: '#e6c665',
          }}
        >
          {step}
        </span>
        <div
          style={{
            height: '48px',
            borderRadius: '12px',
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
          }}
        />
        <div
          style={{
            height: '48px',
            borderRadius: '12px',
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
          }}
        />
      </div>
    ))}
  </div>
);

export const useCalendly = (): CalendlyContextValue => {
  const ctx = useContext(CalendlyContext);
  if (!ctx) throw new Error('useCalendly must be used inside CalendlyProvider');
  return ctx;
};

export const CalendlyProvider = ({
  children,
  warmOnIdle = !import.meta.env.VITEST,
}: CalendlyProviderProps) => {
  const [isOpen, setIsOpen] = useState(false);

  const prefetchCalendly = useCallback(() => {
    warmCalendlyScheduler();
  }, []);

  const openCalendly = useCallback(() => {
    warmCalendlyScheduler();
    setIsOpen(true);
  }, []);

  const closeCalendly = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
    if (!warmOnIdle || typeof window === 'undefined') return undefined;

    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(
        () => {
          warmCalendlyScheduler();
        },
        { timeout: IDLE_WARMUP_TIMEOUT_MS },
      );
      return () => {
        if (typeof window.cancelIdleCallback === 'function') {
          window.cancelIdleCallback(idleId);
        }
      };
    }

    const timerId = window.setTimeout(() => {
      warmCalendlyScheduler();
    }, FALLBACK_WARMUP_DELAY_MS);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [warmOnIdle]);

  const PreloadedBridge = ResolvedSchedulerBridge;

  return (
    <CalendlyContext.Provider value={{ openCalendly, closeCalendly, prefetchCalendly, isOpen }}>
      {children}

      <Modal isOpen={isOpen} onClose={closeCalendly} size="xl" variant="glass">
        <Modal.Header title="Schedule a meeting" onClose={closeCalendly} />
        <Modal.Body>
          {isOpen ? (
            PreloadedBridge ? (
              <PreloadedBridge onClose={closeCalendly} />
            ) : (
              <Suspense fallback={<SchedulerSuspenseSkeleton />}>
                <LazyAuthedMindLightScheduler onClose={closeCalendly} />
              </Suspense>
            )
          ) : null}
        </Modal.Body>
      </Modal>
    </CalendlyContext.Provider>
  );
};
