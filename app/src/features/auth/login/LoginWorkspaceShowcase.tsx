import { Suspense, useEffect, useRef, useState } from 'react';
import { EmbeddedActualWorkspace, HeroPhoneIMessage } from '@features/simple-landing';
import styles from './loginLayout.module.css';

const EMPTY_APPROVED = new Set<string>();
const EMPTY_PROMPTS: Readonly<Record<string, readonly string[]>> = {};
const NOOP = () => undefined;

const PHONE_ROLES = [
  { key: 'donors_volunteers', label: 'Anyone & Donors' },
  { key: 'foundations', label: 'Foundations' },
  { key: 'staff', label: 'Charities' },
] as const;

type PhonePreviewRole = (typeof PHONE_ROLES)[number]['key'];

export interface LoginWorkspaceShowcaseProps {
  mode?: 'workspace' | 'phone';
}

export default function LoginWorkspaceShowcase({
  mode = 'workspace',
}: LoginWorkspaceShowcaseProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [activeRoomIdx, setActiveRoomIdx] = useState(0);
  const [philReplyOpen, setPhilReplyOpen] = useState(false);
  const [phoneRole, setPhoneRole] = useState<PhonePreviewRole>('donors_volunteers');
  const [phoneScale, setPhoneScale] = useState(1.18);

  useEffect(() => {
    if (mode !== 'phone') return undefined;
    const node = frameRef.current;
    if (!node || typeof ResizeObserver === 'undefined') return undefined;

    const updateScale = () => {
      const { width, height } = node.getBoundingClientRect();
      if (!width || !height) return;
      const byWidth = (width - 64) / 304;
      const byHeight = (height - 110) / 590;
      const next = Math.max(0.82, Math.min(1.48, Math.min(byWidth, byHeight)));
      setPhoneScale(Number(next.toFixed(3)));
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(node);
    return () => observer.disconnect();
  }, [mode]);

  return (
    <aside
      className={styles.showcaseColumn}
      aria-label={
        mode === 'phone'
          ? 'Preview of texting Phil on iMessage'
          : 'Preview of the Mind Light workspace'
      }
      data-testid="login-workspace-showcase"
    >
      <div ref={frameRef} className={styles.showcaseFrame}>
        <img
          src="/images/login-gold-backdrop.jpg"
          alt=""
          className={styles.backdropImage}
          loading="eager"
          decoding="async"
        />
        <div className={styles.backdropScrim} />

        {mode === 'phone' ? (
          <div className={styles.phoneStage} data-testid="login-phone-showcase">
            <div className={styles.phoneRolePills} role="group" aria-label="Preview Phil for">
              {PHONE_ROLES.map((item) => {
                const active = item.key === phoneRole;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPhoneRole(item.key)}
                    className={`${styles.phoneRolePill} ${
                      active ? styles.phoneRolePillActive : ''
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div className={styles.phoneCenterWrap}>
              <div className={styles.phoneScaler} style={{ transform: `scale(${phoneScale})` }}>
                <Suspense
                  fallback={
                    <div className={styles.workspaceLoading}>Loading Phil on iMessage...</div>
                  }
                >
                  <HeroPhoneIMessage roleKey={phoneRole} showIMessageApps hideComposer />
                </Suspense>
              </div>
            </div>
          </div>
        ) : (
          <div className={styles.windowStage}>
            <div className={styles.workspaceWindow}>
              <div className={styles.workspaceScaledInner}>
                <Suspense
                  fallback={
                    <div className={styles.workspaceLoading}>Loading Mind Light workspace...</div>
                  }
                >
                  <EmbeddedActualWorkspace
                    stakeholderRole="staff"
                    activeIdx={activeRoomIdx}
                    demoBeat={0}
                    demoPlaying={false}
                    approvedKeys={EMPTY_APPROVED}
                    customPromptsByTab={EMPTY_PROMPTS}
                    philReplyOpen={philReplyOpen}
                    hideActivityStrip
                    hidePreviewChrome
                    onSelectRoomIdx={(idx) => {
                      setActiveRoomIdx(idx);
                      setPhilReplyOpen(false);
                    }}
                    onTakeOver={NOOP}
                    onApproveCard={NOOP}
                    onBuildCustomCard={NOOP}
                    onTogglePhilReply={setPhilReplyOpen}
                  />
                </Suspense>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
