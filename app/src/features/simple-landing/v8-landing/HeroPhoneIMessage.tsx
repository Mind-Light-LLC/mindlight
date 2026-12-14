import React, { useEffect, useId, useRef, useState } from 'react';
import { useInRouterContext, useNavigate, type NavigateFunction } from 'react-router';
import { AppleWalletPassCard, InlineWalletAttachment } from './AppleWalletPassCard';
import { HeroPhoneHeader } from './HeroPhoneHeader';
import { EveryOrgDonateCard, IMessageBottomBar } from './IMessageAppsShowcase';
import { IMessagePhotoBubble } from './IMessagePhotoBubble';
import { normalizeVisitorPhone } from './TextPhilIMessageSection';
import styles from './heroDevices.module.css';
import secStyles from './landingSections.module.css';
import { FOLLOW_UP_MESSAGES_BY_ROLE, type ExtendedStreamMessage } from './personaFollowUpMessages';
import { getPositionPersona, type AudienceRoleKey } from './positionPersonasData';

function RouterNavigateBridge({
  navRef,
}: {
  navRef: React.MutableRefObject<NavigateFunction | null>;
}): null {
  navRef.current = useNavigate();
  return null;
}

export interface HeroPhoneIMessageProps {
  roleKey: AudienceRoleKey;
  preferredApp?: 'imessage' | 'wallet';
  reducedMotion?: boolean;
  screenOff?: boolean;
  showIMessageApps?: boolean;
  hideComposer?: boolean;
  onContinueWithPhone?: (verifyHref: string, e164Phone: string) => void;
}

export function HeroPhoneIMessage({
  roleKey,
  preferredApp = 'imessage',
  reducedMotion = false,
  screenOff = false,
  showIMessageApps = false,
  hideComposer = false,
  onContinueWithPhone,
}: HeroPhoneIMessageProps): JSX.Element {
  const inRouter = useInRouterContext();
  const navigateRef = useRef<NavigateFunction | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartScrollRef = useRef(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const inputId = useId();

  const persona = getPositionPersona(roleKey);
  const fullMessages: ReadonlyArray<ExtendedStreamMessage> = [
    ...persona.messages,
    ...(FOLLOW_UP_MESSAGES_BY_ROLE[roleKey] ?? []),
  ];
  const canShowWallet = Boolean(persona.hasAppleWallet);
  const [walletSheetOpen, setWalletSheetOpen] = useState(
    canShowWallet && preferredApp === 'wallet',
  );
  const initialVisibleCount = Math.min(5, fullMessages.length);
  const [visibleCount, setVisibleCount] = useState(
    reducedMotion ? fullMessages.length : initialVisibleCount,
  );
  const [isTyping, setIsTyping] = useState(false);
  const [reactedIds, setReactedIds] = useState<Set<string>>(
    () =>
      new Set(
        fullMessages
          .slice(0, initialVisibleCount)
          .filter((m) => m.tapback)
          .map((m) => m.id),
      ),
  );
  const [readIds, setReadIds] = useState<Set<string>>(
    () =>
      new Set(
        fullMessages
          .slice(0, initialVisibleCount)
          .filter((m) => m.from === 'user')
          .map((m) => m.id),
      ),
  );
  const [extraMessages, setExtraMessages] = useState<ExtendedStreamMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);

  // Open Apple Wallet automatically ONLY for Donors/Volunteers & Beneficiaries when preferred
  useEffect(() => {
    setWalletSheetOpen(Boolean(persona.hasAppleWallet) && preferredApp === 'wallet');
  }, [persona.hasAppleWallet, preferredApp, roleKey]);

  // Authentic iMessage flow: opens as an active thread (5 messages already exchanged),
  // then smoothly delivers the remaining live messages with realistic Delivered -> Read -> typing -> reply.
  useEffect(() => {
    setExtraMessages([]);
    setPhoneError(null);
    if (reducedMotion) {
      setVisibleCount(fullMessages.length);
      setIsTyping(false);
      setReactedIds(new Set(fullMessages.filter((m) => m.tapback).map((m) => m.id)));
      setReadIds(new Set(fullMessages.filter((m) => m.from === 'user').map((m) => m.id)));
      return undefined;
    }

    const startCount = Math.min(5, fullMessages.length);
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    setVisibleCount(startCount);
    setIsTyping(false);
    setReactedIds(
      new Set(
        fullMessages
          .slice(0, startCount)
          .filter((m) => m.tapback)
          .map((m) => m.id),
      ),
    );
    setReadIds(
      new Set(
        fullMessages
          .slice(0, startCount)
          .filter((m) => m.from === 'user')
          .map((m) => m.id),
      ),
    );

    let elapsed = 1600;
    for (let idx = startCount; idx < fullMessages.length; idx += 1) {
      const prevMsg = fullMessages[idx - 1];
      const nextMsg = fullMessages[idx];

      if (nextMsg.from === 'phil') {
        if (prevMsg.from === 'user') {
          const readId = prevMsg.id;
          timers.push(
            setTimeout(() => {
              setReadIds((prev) => new Set(prev).add(readId));
            }, elapsed),
          );
          elapsed += 650;
          if (prevMsg.tapback) {
            const reactId = prevMsg.id;
            timers.push(
              setTimeout(() => {
                setReactedIds((prev) => new Set(prev).add(reactId));
              }, elapsed),
            );
            elapsed += 550;
          }
        }
        timers.push(setTimeout(() => setIsTyping(true), elapsed));
        elapsed += 1700;
        const revealCount = idx + 1;
        timers.push(
          setTimeout(() => {
            setIsTyping(false);
            setVisibleCount(revealCount);
          }, elapsed),
        );
        elapsed += 2200;
      } else {
        const revealCount = idx + 1;
        timers.push(setTimeout(() => setVisibleCount(revealCount), elapsed));
        elapsed += 1500;
      }
    }

    return () => timers.forEach((t) => clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fullMessages derives deterministically from roleKey
  }, [reducedMotion, roleKey]);

  const renderedMessages = [...fullMessages.slice(0, visibleCount), ...extraMessages];
  const lastUserIdx = renderedMessages.reduce((acc, m, i) => (m.from === 'user' ? i : acc), -1);

  useEffect(() => {
    const el = scrollBodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [isTyping, renderedMessages.length]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.clientY;
    dragStartScrollRef.current = scrollBodyRef.current?.scrollTop ?? 0;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null || !scrollBodyRef.current) return;
    scrollBodyRef.current.scrollTop =
      dragStartScrollRef.current + (dragStartYRef.current - e.clientY);
  };

  const handlePointerUp = () => {
    dragStartYRef.current = null;
  };

  const handleSend = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setPhoneError('Enter a 10-digit mobile number to text Phil.');
      inputRef.current?.focus();
      return;
    }
    const e164 = normalizeVisitorPhone(trimmed);
    if (e164) {
      setPhoneError(null);
      setInputValue('');
      const verifyHref = `/verify-phone?${new URLSearchParams({ phone: e164 }).toString()}`;
      onContinueWithPhone?.(verifyHref, e164);
      if (navigateRef.current) navigateRef.current(verifyHref);
      return;
    }
    setPhoneError(null);
    setInputValue('');
    const id = `u-${Date.now()}`;
    setReactedIds((prev) => new Set(prev).add(id));
    setExtraMessages((prev) => [
      ...prev,
      { id, from: 'user', text: trimmed, tapback: '👍' },
      {
        id: `${id}-r`,
        from: 'phil',
        text: 'Drop your 10-digit mobile number below and I will text you right on your phone.',
      },
    ]);
  };

  return (
    <div
      className={styles.iphone3dShell}
      data-testid="hero-iphone-imessage"
      data-phone-channel="imessage"
      data-phone-screen={screenOff ? 'off' : 'on'}
    >
      {inRouter ? <RouterNavigateBridge navRef={navigateRef} /> : null}
      <div className={styles.iphoneSideBtn} aria-hidden="true" />

      <div className={styles.iphoneScreen}>
        <div
          className={`${styles.iphoneSleepVeil} ${screenOff ? styles.iphoneSleepVeilOn : ''}`}
          aria-hidden="true"
        />
        <HeroPhoneHeader personName={persona.personName} />

        {/* Scrollable / Swipeable iMessage Thread */}
        <div
          key={roleKey}
          ref={scrollBodyRef}
          className={`${styles.iosSwipeBody} ${styles.workspaceCrossfade}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <div style={{ textAlign: 'center', fontSize: 9.5, color: '#8e8e93', fontWeight: 600 }}>
            iMessage · Today 9:41 AM
          </div>

          {renderedMessages.map((msg, idx) => {
            const isVeryLastUser = idx === lastUserIdx;
            const isMarkedRead = readIds.has(msg.id) || idx < renderedMessages.length - 1;
            const readLabel = msg.readTime ?? `Read 9:${41 + Math.min(idx, 4)} AM`;

            if (msg.from === 'user') {
              const showTapback = Boolean(msg.tapback && reactedIds.has(msg.id));
              return (
                <div
                  key={msg.id}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}
                >
                  {msg.photo ? (
                    <div style={{ position: 'relative' }}>
                      {showTapback ? (
                        <span
                          className={`${secStyles.imsgTapback} ${styles.tapbackPop}`}
                          aria-hidden="true"
                        >
                          {msg.tapback}
                        </span>
                      ) : null}
                      <IMessagePhotoBubble photo={msg.photo} caption={msg.text} />
                    </div>
                  ) : (
                    <div
                      className={secStyles.imsgBubbleOut}
                      style={{
                        position: 'relative',
                        maxWidth: '84%',
                        marginBottom: showTapback && !isVeryLastUser ? 8 : 0,
                        textAlign: 'left',
                        fontSize: 11.8,
                        lineHeight: 1.35,
                        padding: '7px 11px',
                      }}
                    >
                      {showTapback ? (
                        <span
                          className={`${secStyles.imsgTapback} ${styles.tapbackPop}`}
                          aria-hidden="true"
                        >
                          {msg.tapback}
                        </span>
                      ) : null}
                      <span>{msg.text}</span>
                    </div>
                  )}
                  {isVeryLastUser ? (
                    <span
                      style={{
                        fontSize: 9.5,
                        fontWeight: 500,
                        color: '#8e8e93',
                        marginTop: 3,
                        paddingRight: 4,
                      }}
                    >
                      {isMarkedRead ? readLabel : 'Delivered'}
                    </span>
                  ) : null}
                </div>
              );
            }

            if (msg.kind === 'wallet-pass' && canShowWallet) {
              return (
                <div
                  key={msg.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 5,
                  }}
                >
                  <div
                    className={secStyles.imsgBubbleIn}
                    style={{
                      maxWidth: '86%',
                      textAlign: 'left',
                      fontSize: 11.8,
                      padding: '7px 11px',
                    }}
                  >
                    {msg.text}
                  </div>
                  <InlineWalletAttachment
                    wallet={persona.wallet}
                    onOpen={() => setWalletSheetOpen(true)}
                  />
                </div>
              );
            }

            return (
              <div key={msg.id} style={{ display: 'flex', justifyContent: 'flex-start' }}>
                <div
                  className={secStyles.imsgBubbleIn}
                  style={{
                    maxWidth: '86%',
                    textAlign: 'left',
                    fontSize: 11.8,
                    lineHeight: 1.35,
                    padding: '7px 11px',
                  }}
                >
                  {msg.text}
                </div>
              </div>
            );
          })}

          {showIMessageApps ? (
            <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: 2 }}>
              <EveryOrgDonateCard />
            </div>
          ) : null}

          {isTyping ? (
            <div
              style={{ display: 'flex', justifyContent: 'flex-start' }}
              aria-label="Phil is typing"
              data-testid="iphone-typing-indicator"
            >
              <div className={`${secStyles.imsgBubbleIn} ${styles.typingBubble}`}>
                <span className={styles.typingDot} />
                <span className={styles.typingDot} />
                <span className={styles.typingDot} />
              </div>
            </div>
          ) : null}
        </div>

        <IMessageBottomBar
          hideComposer={hideComposer}
          showIMessageApps={showIMessageApps}
          canShowWallet={canShowWallet}
          phoneError={phoneError}
          inputId={inputId}
          inputRef={inputRef}
          inputValue={inputValue}
          onInputChange={(val) => {
            setInputValue(val);
            if (phoneError) setPhoneError(null);
          }}
          onSend={handleSend}
          onOpenWallet={() => setWalletSheetOpen(true)}
        />

        {canShowWallet && walletSheetOpen ? (
          <AppleWalletPassCard wallet={persona.wallet} onDone={() => setWalletSheetOpen(false)} />
        ) : null}
      </div>
    </div>
  );
}
