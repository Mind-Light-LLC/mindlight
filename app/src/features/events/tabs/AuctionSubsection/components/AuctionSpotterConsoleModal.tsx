// dialog-contract: exempt -- delegates overlay lifecycle to AuctionModal which satisfies the Modal contract
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Radio, Zap, Check } from 'lucide-react';
import { AuctionModal } from './AuctionModal';
import { SpotterRecentList, type SpotterEntry } from './SpotterRecentList';
import styles from './spotterConsole.module.css';

interface AuctionSpotterConsoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventId?: string;
}

const PRESET_AMOUNTS = [100, 250, 500, 1000, 2500, 5000, 10000];

export function AuctionSpotterConsoleModal({
  isOpen,
  onClose,
  eventId = 'default',
}: AuctionSpotterConsoleModalProps) {
  const [paddleNumber, setPaddleNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [recentBids, setRecentBids] = useState<SpotterEntry[]>([]);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const paddleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => paddleInputRef.current?.focus(), 80);
    }
  }, [isOpen]);

  const guessedDonorName = paddleNumber ? `Paddle Holder #${paddleNumber}` : 'Enter paddle number';

  const handleRecordBid = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const numAmount = Number(amount);
      const cleanPaddle = paddleNumber.trim();
      if (!cleanPaddle || !numAmount || numAmount <= 0) return;

      const newEntry: SpotterEntry = {
        id: `bid-${Date.now()}`,
        paddleNumber: cleanPaddle,
        donorName: guessedDonorName,
        amount: numAmount,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      // 1. Update local console state
      setRecentBids((prev) => [newEntry, ...prev]);

      // 2. Broadcast to live stage screen
      try {
        window.dispatchEvent(
          new CustomEvent('mindlight:stage_pledge', {
            detail: {
              id: newEntry.id,
              paddleNumber: cleanPaddle,
              donorName: guessedDonorName,
              amount: numAmount,
              timestamp: 'Just now',
            },
          }),
        );
        localStorage.setItem(`mindlight_stage_pledge_${eventId}`, JSON.stringify(newEntry));
      } catch {
        // Ignore local storage error in sandboxed environment
      }

      setFeedbackMsg(`Recorded: Paddle #${cleanPaddle} for $${numAmount.toLocaleString()}`);
      setTimeout(() => setFeedbackMsg(null), 3000);

      // Reset for next spotter entry
      setPaddleNumber('');
      setAmount('');
      paddleInputRef.current?.focus();
    },
    [amount, eventId, guessedDonorName, paddleNumber],
  );

  const handleUndo = useCallback((id: string) => {
    setRecentBids((prev) => prev.filter((b) => b.id !== id));
  }, []);

  if (!isOpen) return null;

  return (
    <AuctionModal title="Live Gala Spotter Console" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div className={styles.connectionBanner}>
          <Radio size={16} />
          <span>Connected live to Ballroom Stage Projector. Press Enter to submit bid.</span>
        </div>

        <form
          onSubmit={handleRecordBid}
          style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
        >
          <div className={styles.inputGrid}>
            <div>
              <label htmlFor="spotter-paddle-input" className={styles.label}>
                PADDLE #
              </label>
              <input
                id="spotter-paddle-input"
                ref={paddleInputRef}
                type="text"
                pattern="[0-9]*"
                inputMode="numeric"
                value={paddleNumber}
                onChange={(e) => setPaddleNumber(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 104"
                className={styles.paddleInput}
                required
              />
            </div>

            <div>
              <label htmlFor="spotter-amount-input" className={styles.label}>
                PLEDGE AMOUNT ($)
              </label>
              <input
                id="spotter-amount-input"
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 2500"
                className={styles.amountInput}
                required
              />
            </div>
          </div>

          <div>
            <div className={styles.presetTitle}>QUICK PLEDGE PRESETS</div>
            <div className={styles.presetGroup}>
              {PRESET_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmount(String(amt))}
                  className={Number(amount) === amt ? styles.presetBtnActive : styles.presetBtn}
                >
                  ${amt >= 1000 ? `${amt / 1000}k` : amt}
                </button>
              ))}
            </div>
          </div>

          {feedbackMsg ? (
            <div className={styles.feedbackMessage}>
              <Check size={16} /> {feedbackMsg}
            </div>
          ) : null}

          <button type="submit" className={styles.submitBtn}>
            <Zap size={18} /> Record & Broadcast to Stage
          </button>
        </form>

        <SpotterRecentList recentBids={recentBids} onUndo={handleUndo} />
      </div>
    </AuctionModal>
  );
}
