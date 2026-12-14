import React, { Suspense, lazy, useCallback, useRef, useState } from 'react';
import { ArrowUp, Mic, Plus, Square } from 'lucide-react';
import {
  PHIL_COMPOSER_ACCEPT,
  usePhilStageDocumentListener,
  validatePhilComposerAttachment,
} from '../../hooks/philViewComposerHandlers';
import { isPhilVoiceBeaconEnabled } from '../../constants/philVoice';
import type { PhilPillBarLiveVoiceProps } from './PhilPillBarLiveVoiceRow';
import { PhilVoiceBeacon } from './PhilVoiceBeacon';
import { PillBarAttachment } from './PillBarAttachment';
import { PillBarChip } from './PillBarChip';
import { PILL_BAR_FIELD_LABEL, type PillBarChip as PillBarChipModel } from './pillBarCopy';
import { pillBarBeaconState } from './philVoiceBeaconState';
import styles from './pillBar.module.css';

const LazyPhilPillBarLiveVoiceRow = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy-load inline live voice row only when call is active
  import('./PhilPillBarLiveVoiceRow').then((m) => ({ default: m.PhilPillBarLiveVoiceRow })),
);

export type { PhilPillBarLiveVoiceProps };

export interface PhilPillBarVoice {
  /** Voice is offered on this plan, in this browser, with the flag on. */
  available: boolean;
  /** True while capturing. */
  isArmed: boolean;
  /** Start or stop a capture. The transcript sends through the island handoff. */
  toggle: () => void;
}

export interface PhilPillBarProps {
  /** Hidden while the sheet is open; the thread opens above, never a second composer. */
  hidden: boolean;
  /** Dropped below the viewport when Team Chat owns the workspace bottom edge. */
  footClaimed?: boolean;
  /** Phil working, something waiting on you, or a thread to resume; null shows no chip. */
  chip: PillBarChipModel | null;
  /** The chip orb's current hover reaction class name, from `useOrbReaction`. */
  reaction: string | null;
  placeholder: string;
  voice: PhilPillBarVoice;
  /** Active two-way live voice state for inline rendering on the pill bar. */
  liveVoice?: PhilPillBarLiveVoiceProps | null;
  /** Open the sheet on the live thread without sending anything. */
  onOpen: () => void;
  /** Send the typed text, the picked file, or both as the first turn of a new thread. */
  onSend: (text: string, file: File | null) => void;
  /** Fire one orb reaction (hover or focus on the chip). */
  onOrbReact: () => void;
}

/** The same files the sheet's composer takes (`PhilInputArea`). */
const ACCEPT = PHIL_COMPOSER_ACCEPT;
const FIELD_MAX_HEIGHT = 96;
const FOOT_CLAIMED_BAR_STYLE: React.CSSProperties = {
  opacity: 0,
  pointerEvents: 'none',
  visibility: 'hidden',
  transform: 'translateX(-50%) translateY(96px)',
};

/**
 * The conversation pill bar: the one place to talk to Phil on every surface
 * where a chat makes sense. Since 2026-11-16 (the bar states board): a plus to
 * add a file, a 16px field at medium weight, the mic where the plan allows it,
 * and send, which turns dark once there is text or a file. The orb and the word
 * Phil left the bar; their signal lives in one chip (`PillBarChip`) that shows
 * only while it says something and opens the sheet.
 *
 * Enter sends, Shift+Enter breaks the line. A picked file shows as a card inside
 * the bar; nothing is sent until the person sends.
 */
export function PhilPillBar({
  hidden,
  footClaimed = false,
  chip,
  reaction,
  placeholder,
  voice,
  liveVoice = null,
  onOpen,
  onSend,
  onOrbReact,
}: PhilPillBarProps) {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const ready = text.trim().length > 0 || file !== null;
  // The voice beacon replaces the mic and stop icons while its flag is on;
  // the button, its label and its pressed state stay the same.
  const beaconOn = isPhilVoiceBeaconEnabled();
  const beaconState = pillBarBeaconState({
    isArmed: voice.isArmed,
    attention: chip?.kind === 'attention',
  });
  const liveCallActive = Boolean(
    liveVoice && (liveVoice.isLive || liveVoice.isConnecting || Boolean(liveVoice.liveError)),
  );
  const barListening = liveCallActive
    ? Boolean(liveVoice?.isLive && !liveVoice?.isMuted)
    : voice.isArmed;

  const send = useCallback(() => {
    const next = text.trim();
    if (!next && !file) return;
    setText('');
    setFile(null);
    setFileError(null);
    const field = fieldRef.current;
    if (field) field.style.height = '';
    onSend(next, file);
  }, [file, onSend, text]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
      event.preventDefault();
      send();
    },
    [send],
  );

  const handleChange = useCallback((event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(event.target.value);
    const field = event.target;
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight, FIELD_MAX_HEIGHT)}px`;
  }, []);

  const handlePick = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    const validation = validatePhilComposerAttachment(picked);
    if ('message' in validation) {
      setFileError(validation.message);
      return;
    }
    setFileError(null);
    setFile(picked);
    fieldRef.current?.focus();
  }, []);

  usePhilStageDocumentListener((payload) => {
    setFileError(null);
    if (payload.submit) {
      onSend(payload.prompt, null);
      return;
    }
    setText(payload.prompt);
    onOpen();
  }, !hidden);

  const removeFile = useCallback(() => {
    setFile(null);
    fieldRef.current?.focus();
  }, []);

  const chipNode = chip ? (
    <PillBarChip
      chip={chip}
      expanded={hidden}
      reaction={reaction}
      onOpen={onOpen}
      onReact={onOrbReact}
    />
  ) : null;

  return (
    <div
      className={`${styles.bar} ${hidden ? styles.barHidden : ''}`}
      style={footClaimed ? FOOT_CLAIMED_BAR_STYLE : undefined}
      data-focused={focused && !liveCallActive ? 'true' : 'false'}
      data-listening={barListening ? 'true' : 'false'}
      data-has-file={file && !liveCallActive ? 'true' : 'false'}
      data-testid="phil-island-bar"
    >
      {liveCallActive && liveVoice ? (
        <Suspense fallback={null}>
          <LazyPhilPillBarLiveVoiceRow {...liveVoice} onOpen={onOpen} />
        </Suspense>
      ) : (
        <>
          {file ? (
            <div className={styles.attachmentRow}>
              <PillBarAttachment file={file} onRemove={removeFile} />
            </div>
          ) : null}
          {fileError ? (
            <p className={styles.fileError} role="alert" data-testid="phil-island-file-error">
              {fileError}
            </p>
          ) : null}

          <div className={styles.row}>
            <button
              type="button"
              className={`${styles.iconButton} ${styles.control}`}
              onClick={() => pickerRef.current?.click()}
              aria-label="Add a file"
              title="Add a file"
              data-testid="phil-island-add-file"
            >
              <Plus size={20} aria-hidden="true" />
            </button>
            <input
              ref={pickerRef}
              type="file"
              accept={ACCEPT}
              className={styles.picker}
              onChange={handlePick}
              tabIndex={-1}
              aria-hidden="true"
              data-testid="phil-island-file-input"
            />

            {chip && chip.kind !== 'idle' ? chipNode : null}

            {voice.isArmed ? (
              <span className={styles.listening} data-testid="phil-island-listening">
                <span className={styles.levelBars} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                </span>
                <span className={styles.listeningText}>Listening. Say what you need.</span>
              </span>
            ) : (
              <textarea
                ref={fieldRef}
                className={styles.field}
                value={text}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder={placeholder}
                aria-label={PILL_BAR_FIELD_LABEL}
                rows={1}
                enterKeyHint="send"
                data-testid="phil-island-field"
              />
            )}

            {chip && chip.kind === 'idle' ? chipNode : null}

            {voice.available ? (
              <button
                type="button"
                className={`${styles.iconButton} ${
                  beaconOn ? styles.beaconButton : voice.isArmed ? styles.stop : styles.control
                }`}
                onClick={voice.toggle}
                aria-label={voice.isArmed ? 'Stop listening' : 'Talk to Phil'}
                title={voice.isArmed ? 'Stop listening' : 'Talk to Phil'}
                aria-pressed={voice.isArmed}
                data-beacon={beaconOn ? beaconState : undefined}
                data-testid="phil-island-voice"
              >
                {beaconOn ? (
                  <PhilVoiceBeacon state={beaconState} />
                ) : voice.isArmed ? (
                  <Square size={13} aria-hidden="true" />
                ) : (
                  <Mic size={19} aria-hidden="true" />
                )}
              </button>
            ) : null}

            <button
              type="button"
              className={`${styles.iconButton} ${styles.send}`}
              onClick={send}
              disabled={!ready}
              aria-label="Send"
              title="Send"
              data-ready={ready ? 'true' : 'false'}
              data-testid="phil-island-send"
            >
              <ArrowUp size={19} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
