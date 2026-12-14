import React, { useEffect, useId, useRef, useState } from 'react';
import pantryPhotoUrl from '../assets/pantry-food-delivery.jpg';
import secStyles from './landingSections.module.css';
import shellStyles from './landingShell.module.css';
import type { PhilTextChannel } from './textPhilThreadsData';

export interface RenderedBubble {
  id: string;
  from: 'user' | 'phil';
  text: string;
  tapback?: '👍' | '❤️';
  read: boolean;
}

export interface IMessageDeviceFrameProps {
  channel?: PhilTextChannel;
  senderBadge: string;
  showPhoto: boolean;
  bubbles: ReadonlyArray<RenderedBubble>;
  isTyping: boolean;
  inputValue: string;
  awaitingPhonePrompt: string | null;
  phoneError?: string | null;
  onChangeInput: (val: string) => void;
  onSend: (rawText: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}

const S = {
  dot: { width: 6, height: 6, borderRadius: 999, background: '#71717a' },
  battery: {
    width: 18,
    height: 9,
    borderRadius: 3,
    border: '1.2px solid #09090b',
    padding: 1.2,
    display: 'inline-flex',
  },
  userWrap: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end' },
  receipt: { font: '500 9.5px/1.2 inherit', marginTop: 2, paddingRight: 4, color: '#71717a' },
  hint: { margin: '0 0 2px', font: '600 11px/1.35 inherit', color: '#3f3f46', padding: '0 2px' },
  err: { margin: '0 0 2px', font: '700 11px/1.35 inherit', color: '#b91c1c', padding: '0 2px' },
  input: {
    width: '100%',
    minWidth: 0,
    border: 0,
    outline: 'none',
    background: 'transparent',
    font: 'inherit',
    fontSize: '1rem',
    fontWeight: 600,
    color: '#09090b',
  },
  submit: {
    minHeight: 44,
    minWidth: 44,
    padding: '0 13px',
    borderRadius: 999,
    border: 0,
    color: '#ffffff',
    font: '700 12.5px/1 inherit',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    flexShrink: 0,
    outlineOffset: 2,
  },
} satisfies Record<string, React.CSSProperties>;

function buildPillStyle(isSms: boolean, focused: boolean, hasError: boolean): React.CSSProperties {
  const accent = isSms ? '#167932' : '#0066dc';
  const ringRest = isSms ? 'rgba(22, 121, 50, 0.22)' : 'rgba(0, 102, 220, 0.22)';
  const ringStrong = isSms ? 'rgba(22, 121, 50, 0.34)' : 'rgba(0, 102, 220, 0.34)';
  const glowRest = isSms ? 'rgba(22, 121, 50, 0.28)' : 'rgba(0, 102, 220, 0.28)';
  const glowStrong = isSms ? 'rgba(22, 121, 50, 0.44)' : 'rgba(0, 102, 220, 0.44)';
  const border = hasError
    ? '1.5px solid #b91c1c'
    : focused
      ? `2px solid ${accent}`
      : `1.5px solid ${accent}`;
  const shadow = hasError
    ? '0 0 0 4px rgba(185, 28, 28, 0.16)'
    : focused
      ? `0 0 0 4px ${ringStrong}, 0 0 28px ${glowStrong}`
      : `0 0 0 3.5px ${ringRest}, 0 0 22px ${glowRest}`;
  return {
    background: '#ffffff',
    padding: '3px 3px 3px 13px',
    gap: 8,
    border,
    boxShadow: shadow,
    transition: 'border-color 150ms ease, box-shadow 150ms ease',
  };
}

function DeviceThreadView({
  p,
  threadMountRef,
}: {
  p: IMessageDeviceFrameProps;
  threadMountRef: React.RefObject<HTMLDivElement | null>;
}): JSX.Element {
  const channel = p.channel ?? 'imessage';
  const isSms = channel === 'sms';
  return (
    <div
      ref={threadMountRef}
      aria-live="polite"
      className={secStyles.imsgThread}
      style={{ flex: 1, minHeight: 416 }}
    >
      <div style={{ textAlign: 'center', fontSize: 10, color: '#71717a', paddingBottom: 2 }}>
        <div style={{ fontWeight: 600 }}>Today 9:42 AM</div>
      </div>
      {p.showPhoto ? (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <div style={{ maxWidth: '80%', borderRadius: 16, overflow: 'hidden' }}>
            <img
              src={pantryPhotoUrl}
              alt="Volunteer photo of fresh produce crates and bread loaves delivered to the food pantry"
              style={{ width: '100%', height: 112, objectFit: 'cover', display: 'block' }}
            />
          </div>
        </div>
      ) : null}
      {p.bubbles.map((b) =>
        b.from === 'user' ? (
          <div key={b.id} style={S.userWrap}>
            <div
              data-bubble-channel={channel}
              style={{ position: 'relative', maxWidth: '85%' }}
              className={isSms ? secStyles.imsgBubbleSms : secStyles.imsgBubbleOut}
            >
              {!isSms && b.tapback ? (
                <span className={secStyles.imsgTapback} aria-hidden="true">
                  {b.tapback}
                </span>
              ) : null}
              <span>{b.text}</span>
            </div>
            <span style={S.receipt}>
              {isSms ? (b.read ? 'Delivered' : 'Sending...') : b.read ? 'Read' : 'Delivered'}
            </span>
          </div>
        ) : (
          <div key={b.id} style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div style={{ maxWidth: '87%' }} className={secStyles.imsgBubbleIn}>
              {b.text}
            </div>
          </div>
        ),
      )}
      {p.isTyping ? (
        <div style={{ display: 'flex', justifyContent: 'flex-start' }} aria-label="Phil is typing">
          <div
            className={secStyles.imsgBubbleIn}
            style={{ display: 'inline-flex', gap: 4, padding: '9px 13px' }}
          >
            <span style={S.dot} />
            <span style={S.dot} />
            <span style={S.dot} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function IMessageDeviceFrame(props: IMessageDeviceFrameProps): JSX.Element {
  const channel = props.channel ?? 'imessage';
  const phoneError = props.phoneError ?? null;
  const threadMountRef = useRef<HTMLDivElement | null>(null);
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const [focused, setFocused] = useState(false);
  const isSms = channel === 'sms';
  const accentColor = isSms ? '#167932' : '#0066dc';

  useEffect(() => {
    const el = threadMountRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [props.bubbles, props.isTyping]);

  return (
    <div
      className={secStyles.imsgDevice}
      data-phone-channel={channel}
      style={{ maxWidth: 368, height: '100%', display: 'flex', flexDirection: 'column' }}
    >
      <div className={secStyles.imsgScreen} style={{ flex: 1 }}>
        <div className={secStyles.imsgTopBar}>
          <div className={secStyles.imsgStatusBar}>
            <span>9:42</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5 }}>
              <span>5G</span>
              <span aria-hidden="true" style={S.battery}>
                <span style={{ width: '100%', borderRadius: 1.5, background: '#09090b' }} />
              </span>
            </span>
          </div>
          <div className={secStyles.imsgContactHeader}>
            <div className={secStyles.imsgAvatar}>
              <img
                src="/images/mind-light-mark-white.png"
                alt=""
                style={{ width: 20, height: 20 }}
              />
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#09090b' }}>Phil ›</div>
            <div style={{ fontSize: 10, fontWeight: 500, color: '#52525b' }}>
              {props.senderBadge}
            </div>
          </div>
        </div>

        <DeviceThreadView p={props} threadMountRef={threadMountRef} />

        <div className={secStyles.imsgComposer}>
          <label htmlFor={inputId} className={shellStyles.srOnly}>
            Enter your phone number
          </label>
          {props.awaitingPhonePrompt ? (
            <p id={hintId} style={S.hint}>
              Enter your 10-digit mobile number in the box below to verify your phone.
            </p>
          ) : null}
          {phoneError ? (
            <p id={errorId} role="alert" style={S.err}>
              {phoneError}
            </p>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              props.onSend(props.inputValue);
            }}
            style={{ display: 'flex', alignItems: 'center', gap: 8 }}
          >
            <div
              className={secStyles.imsgComposerPill}
              style={buildPillStyle(isSms, focused, Boolean(phoneError))}
            >
              <input
                ref={props.inputRef}
                id={inputId}
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                enterKeyHint="go"
                value={props.inputValue}
                onChange={(e) => props.onChangeInput(e.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                aria-describedby={
                  phoneError && props.awaitingPhonePrompt
                    ? `${hintId} ${errorId}`
                    : phoneError
                      ? errorId
                      : props.awaitingPhonePrompt
                        ? hintId
                        : undefined
                }
                aria-invalid={phoneError ? true : undefined}
                placeholder={
                  props.awaitingPhonePrompt
                    ? 'Enter your 10-digit phone number...'
                    : 'Enter your phone number...'
                }
                style={S.input}
              />
              <button type="submit" style={{ ...S.submit, background: accentColor }}>
                Continue →
              </button>
            </div>
          </form>

          <div aria-hidden="true" className={secStyles.imsgHomeBar} />
        </div>
      </div>
    </div>
  );
}
