import React from 'react';
import { ChevronLeft, Video } from 'lucide-react';
import styles from './heroDevices.module.css';
import secStyles from './landingSections.module.css';

export function HeroPhoneHeader({ personName }: { personName?: string }): JSX.Element {
  return (
    <div className={styles.iosTopChrome} data-contact={personName ?? 'Phil'}>
      <div className={styles.iosStatusRow}>
        <span style={{ letterSpacing: '-0.02em', fontWeight: 600 }}>9:41</span>
        <div className={styles.dynamicIsland} aria-hidden="true">
          <span
            style={{
              position: 'absolute',
              right: 6,
              top: '50%',
              transform: 'translateY(-50%)',
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: 'radial-gradient(circle at 35% 35%, #2b3a67 0%, #0b0e18 70%)',
            }}
          />
        </div>
        <div
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#09090b' }}
          aria-hidden="true"
        >
          {/* Cellular 4-bar signal */}
          <svg width="13" height="9" viewBox="0 0 13 9" fill="currentColor">
            <rect x="0" y="6.2" width="2" height="2.8" rx="0.6" />
            <rect x="3.2" y="4.4" width="2" height="4.6" rx="0.6" />
            <rect x="6.4" y="2.4" width="2" height="6.6" rx="0.6" />
            <rect x="9.6" y="0.4" width="2" height="8.6" rx="0.6" />
          </svg>
          {/* Wi-Fi */}
          <svg
            width="11"
            height="9"
            viewBox="0 0 14 11"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          >
            <path d="M1.5 3.6a8.2 8.2 0 0 1 11 0" />
            <path d="M3.8 6.1a5 5 0 0 1 6.4 0" />
            <circle cx="7" cy="9" r="1.1" fill="currentColor" stroke="none" />
          </svg>
          {/* iOS Battery */}
          <svg width="19" height="9" viewBox="0 0 22 10" fill="none">
            <rect
              x="0.7"
              y="1"
              width="18"
              height="8"
              rx="2.3"
              stroke="#09090b"
              strokeOpacity="0.45"
              strokeWidth="1.1"
            />
            <rect x="2.1" y="2.4" width="14.2" height="5.2" rx="1.2" fill="#09090b" />
            <path d="M20.2 3.6v2.8a1.2 1.2 0 0 0 0-2.8Z" fill="#09090b" fillOpacity="0.45" />
          </svg>
        </div>
      </div>

      <div className={styles.iosMessagesNav}>
        <span
          className={styles.iosBackBtn}
          style={{ width: 'auto', gap: 1, fontSize: 10.5, fontWeight: 600 }}
          aria-hidden="true"
        >
          <ChevronLeft size={17} strokeWidth={2.3} />
          <span
            style={{
              padding: '0 5px',
              borderRadius: 999,
              background: '#007aff',
              color: '#ffffff',
              fontSize: 9,
              lineHeight: '14px',
              fontWeight: 700,
            }}
          >
            3
          </span>
        </span>
        <div className={styles.iosCenterContact}>
          <div className={secStyles.imsgAvatar} style={{ width: 28, height: 28 }}>
            <img src="/images/mind-light-mark-white.png" alt="" style={{ width: 16, height: 16 }} />
          </div>
          <div style={{ fontSize: 10, fontWeight: 600, color: '#09090b', lineHeight: 1.15 }}>
            Phil ›
          </div>
        </div>
        <span
          style={{
            width: 28,
            display: 'inline-flex',
            justifyContent: 'flex-end',
            color: '#007aff',
          }}
          aria-hidden="true"
        >
          <Video size={15} strokeWidth={1.8} />
        </span>
      </div>
    </div>
  );
}
