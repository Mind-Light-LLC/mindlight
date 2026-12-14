import React, { useEffect, useRef, useState } from 'react';
import { useInRouterContext, useNavigate, type NavigateFunction } from 'react-router';
import { IMessageDeviceFrame, type RenderedBubble } from './IMessageDeviceFrame';
import shellStyles from './landingShell.module.css';
import secStyles from './landingSections.module.css';
import { PHIL_ROLE_CARDS, type PhilRoleKey } from './textPhilThreadsData';

export function normalizeVisitorPhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  if (trimmed.startsWith('+') && digits.length >= 8 && digits.length <= 15) {
    return `+${digits}`;
  }
  return null;
}

function RouterNavigateBridge({
  navRef,
}: {
  navRef: React.MutableRefObject<NavigateFunction | null>;
}): null {
  navRef.current = useNavigate();
  return null;
}

export interface TextPhilIMessageSectionProps {
  reducedMotion: boolean;
  onContinueWithPhone?: (verifyHref: string, e164Phone: string) => void;
}

export function TextPhilIMessageSection({
  reducedMotion,
  onContinueWithPhone,
}: TextPhilIMessageSectionProps): JSX.Element {
  const inRouter = useInRouterContext();
  const navigateRef = useRef<NavigateFunction | null>(null);
  const [roleKey, setRoleKey] = useState<PhilRoleKey>('volunteer');
  const [variantByRole, setVariantByRole] = useState<Record<PhilRoleKey, number>>({
    volunteer: 0,
    board: 0,
    donor: 0,
    director: 0,
  });
  const [bubbles, setBubbles] = useState<RenderedBubble[]>([]);
  const [showPhoto, setShowPhoto] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [awaitingPhonePrompt, setAwaitingPhonePrompt] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [runNonce, setRunNonce] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeRole = PHIL_ROLE_CARDS.find((r) => r.key === roleKey) ?? PHIL_ROLE_CARDS[0];
  const scenario = activeRole.threads[variantByRole[roleKey] % activeRole.threads.length];

  useEffect(() => {
    const [t0, t1, t2, t3] = scenario.turns;
    setShowPhoto(scenario.hasPhoto);
    setAwaitingPhonePrompt(null);
    setPhoneError(null);

    if (reducedMotion) {
      setIsTyping(false);
      setBubbles([
        { id: 'b0', from: 'user', text: t0.text, tapback: t0.tapback, read: true },
        { id: 'b1', from: 'phil', text: t1.text, read: true },
        { id: 'b2', from: 'user', text: t2.text, tapback: t2.tapback, read: true },
        { id: 'b3', from: 'phil', text: t3.text, read: true },
        { id: 'b4', from: 'phil', text: scenario.followUp, read: true },
      ]);
      return undefined;
    }

    setIsTyping(false);
    setBubbles([{ id: 'b0', from: 'user', text: t0.text, read: false }]);

    const timers: Array<ReturnType<typeof setTimeout>> = [
      setTimeout(() => {
        setBubbles([{ id: 'b0', from: 'user', text: t0.text, tapback: t0.tapback, read: true }]);
        setIsTyping(true);
      }, 360),
      setTimeout(() => {
        setIsTyping(false);
        setBubbles((prev) => [...prev, { id: 'b1', from: 'phil', text: t1.text, read: true }]);
      }, 1450),
      setTimeout(() => {
        setBubbles((prev) => [...prev, { id: 'b2', from: 'user', text: t2.text, read: false }]);
      }, 2250),
      setTimeout(() => {
        setBubbles((prev) =>
          prev.map((b) => (b.id === 'b2' ? { ...b, tapback: t2.tapback, read: true } : b)),
        );
        setIsTyping(true);
      }, 2650),
      setTimeout(() => {
        setIsTyping(false);
        setBubbles((prev) => [...prev, { id: 'b3', from: 'phil', text: t3.text, read: true }]);
      }, 3900),
      setTimeout(() => setIsTyping(true), 4600),
      setTimeout(() => {
        setIsTyping(false);
        setBubbles((prev) => [
          ...prev,
          { id: 'b4', from: 'phil', text: scenario.followUp, read: true },
        ]);
      }, 6400),
    ];

    return () => timers.forEach((t) => clearTimeout(t));
  }, [reducedMotion, roleKey, runNonce, scenario]);

  const handleVisitorSend = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setPhoneError('Enter your 10-digit mobile number, like (415) 555-0199, to move forward.');
      inputRef.current?.focus();
      return;
    }

    const e164Phone = normalizeVisitorPhone(trimmed);
    if (e164Phone) {
      setPhoneError(null);
      setAwaitingPhonePrompt(null);
      setInputValue('');
      const verifyHref = `/verify-phone?${new URLSearchParams({ phone: e164Phone }).toString()}`;
      onContinueWithPhone?.(verifyHref, e164Phone);
      if (navigateRef.current) {
        navigateRef.current(verifyHref);
      }
      return;
    }

    if (!/[a-zA-Z]/.test(trimmed)) {
      setPhoneError(
        'Enter all 10 digits of your mobile number, like (415) 555-0199, to move forward.',
      );
      inputRef.current?.focus();
      return;
    }

    const userMsgId = `u-${Date.now()}`;
    setPhoneError(null);
    setInputValue('');
    setAwaitingPhonePrompt(trimmed);
    setBubbles((prev) => [
      ...prev,
      { id: userMsgId, from: 'user', text: trimmed, tapback: '👍', read: true },
      {
        id: `${userMsgId}-r`,
        from: 'phil',
        text: 'I would love to text with you on your phone! Enter your 10-digit mobile number in the box below to verify your phone and move forward.',
        read: true,
      },
    ]);
    inputRef.current?.focus();
  };

  return (
    <section
      id="sec-text-phil"
      tabIndex={-1}
      data-draw-section="true"
      className={`${shellStyles.sectionWrapPhone} ${secStyles.v8SurfaceMorning}`}
      style={{ background: '#ffffff' }}
    >
      {inRouter ? <RouterNavigateBridge navRef={navigateRef} /> : null}
      <div className={shellStyles.sectionContainerCompact}>
        <div className={secStyles.textPhilLayout} style={{ alignItems: 'stretch', gap: 28 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
              gridAutoRows: '1fr',
              gap: 16,
              height: '100%',
            }}
          >
            {PHIL_ROLE_CARDS.map((rc) => {
              const selected = rc.key === roleKey;
              const cardThread = rc.threads[variantByRole[rc.key] % rc.threads.length];
              const cardIsSms = cardThread.channel === 'sms';
              return (
                <button
                  key={rc.key}
                  type="button"
                  aria-pressed={selected}
                  className={secStyles.v8Card}
                  style={{
                    textAlign: 'left',
                    cursor: 'pointer',
                    padding: '24px 24px 22px',
                    borderRadius: 24,
                    minHeight: 272,
                    borderColor: selected
                      ? cardIsSms
                        ? '#167932'
                        : '#0066dc'
                      : 'rgba(24, 24, 27, 0.11)',
                    borderWidth: selected ? 2 : 1,
                    boxShadow: selected
                      ? cardIsSms
                        ? '0 14px 34px rgba(22, 121, 50, 0.12)'
                        : '0 14px 34px rgba(0, 102, 220, 0.12)'
                      : undefined,
                  }}
                  onClick={() => {
                    if (rc.key === roleKey) {
                      setVariantByRole((prev) => ({
                        ...prev,
                        [rc.key]: (prev[rc.key] + 1) % rc.threads.length,
                      }));
                    } else {
                      setRoleKey(rc.key);
                    }
                    setRunNonce((n) => n + 1);
                  }}
                >
                  <div>
                    <h3
                      className={shellStyles.mlSerif}
                      style={{
                        margin: 0,
                        fontSize: 'clamp(1.4rem, 1.95vw, 1.72rem)',
                        fontWeight: 600,
                        lineHeight: 1.08,
                        letterSpacing: '-0.02em',
                        color: '#09090b',
                      }}
                    >
                      {rc.eyebrow}
                    </h3>
                    <div
                      style={{
                        marginTop: 6,
                        fontSize: 13.5,
                        fontWeight: 700,
                        color: cardIsSms ? '#167932' : '#0055b8',
                      }}
                    >
                      {rc.title}
                    </div>
                    <p
                      style={{
                        margin: '10px 0 0',
                        fontSize: 14,
                        lineHeight: 1.56,
                        color: '#3f3f46',
                      }}
                    >
                      {rc.body}
                    </p>
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#09090b', marginTop: 14 }}>
                    Show thread →
                  </div>
                </button>
              );
            })}
          </div>

          <IMessageDeviceFrame
            channel={scenario.channel}
            senderBadge={activeRole.senderBadge}
            showPhoto={showPhoto}
            bubbles={bubbles}
            isTyping={isTyping}
            inputValue={inputValue}
            awaitingPhonePrompt={awaitingPhonePrompt}
            phoneError={phoneError}
            onChangeInput={(val) => {
              setInputValue(val);
              if (phoneError) setPhoneError(null);
            }}
            onSend={handleVisitorSend}
            inputRef={inputRef}
          />
        </div>
      </div>
    </section>
  );
}
