import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { useCalendly } from '@contexts/CalendlyContext';
import { HeroPhoneIMessage } from './HeroPhoneIMessage';
import { LandingClosingSection } from './LandingClosingSection';
import { LandingTopNav } from './LandingTopNav';
import { SandCanvasBackdrop } from './SandCanvasBackdrop';
import { SolutionFaqSection } from './SolutionFaqSection';
import { SolutionHarveyShowcase } from './SolutionHarveyShowcase';
import { SOLUTION_NAV_LIST, SOLUTION_PAGES, type SolutionSlug } from './solutionLandingPageData';
import styles from './solutionLandingPage.module.css';

/* eslint-disable no-restricted-syntax -- code-split embedded workspace out of initial chunk */
const loadEmbeddedWorkspace = () =>
  import('./EmbeddedActualWorkspace').then((m) => ({ default: m.EmbeddedActualWorkspace }));
const EmbeddedActualWorkspace = React.lazy(loadEmbeddedWorkspace);
/* eslint-enable no-restricted-syntax */

if (typeof window !== 'undefined') {
  void loadEmbeddedWorkspace();
}

const EMPTY_PROMPTS: Readonly<Record<string, readonly string[]>> = {};
const NOOP = () => undefined;

export interface SolutionLandingPageProps {
  slug: SolutionSlug;
}

export function SolutionLandingPage({ slug }: SolutionLandingPageProps): JSX.Element {
  const { openCalendly, prefetchCalendly } = useCalendly();
  const spec = SOLUTION_PAGES[slug];
  const [activeRoomIdx, setActiveRoomIdx] = useState(0);
  const [philReplyOpen, setPhilReplyOpen] = useState(false);
  const [approvedKeys, setApprovedKeys] = useState<Set<string>>(() => new Set());

  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    setActiveRoomIdx(0);
    setPhilReplyOpen(false);
    window.scrollTo(0, 0);
  }, [slug]);

  const handleSelectRoomIdx = useCallback((idx: number) => {
    setActiveRoomIdx(idx);
    setPhilReplyOpen(false);
  }, []);

  const handleApproveCard = useCallback((key: string) => {
    setApprovedKeys((prev) => new Set(prev).add(key));
  }, []);

  const otherSolutions = SOLUTION_NAV_LIST.filter((item) => item.slug !== slug);

  return (
    <div className={styles.page} data-audience={slug} data-testid={`solution-page-${slug}`}>
      {slug === 'nonprofits' ? <SandCanvasBackdrop reducedMotion={reducedMotion} /> : null}
      <LandingTopNav
        navTone="morning"
        reducedMotion={reducedMotion}
        onOpenSchedule={openCalendly}
        onPrefetchSchedule={prefetchCalendly}
      />

      <main>
        <section className={styles.heroSection}>
          <div className={styles.inner}>
            <div className={styles.heroHeader}>
              <div>
                <div className={styles.eyebrow}>{spec.eyebrow}</div>
                <h1 className={styles.headline}>{spec.headline}</h1>
              </div>

              <div className={styles.heroRight}>
                <p className={styles.subhead}>{spec.subhead}</p>
                <div className={styles.ctaRow}>
                  {spec.primaryCta.kind === 'schedule' ? (
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      onPointerEnter={prefetchCalendly}
                      onFocus={prefetchCalendly}
                      onClick={openCalendly}
                    >
                      <span>{spec.primaryCta.label}</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  ) : (
                    <Link
                      to={spec.primaryCta.kind === 'text-phil' ? '/login?mode=text-phil' : '/login'}
                      className={styles.primaryBtn}
                    >
                      <span>{spec.primaryCta.label}</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  )}

                  <Link to={spec.secondaryCta.to} className={styles.secondaryBtn}>
                    <span>{spec.secondaryCta.label}</span>
                  </Link>
                </div>
              </div>
            </div>

            <div className={styles.stageFrame}>
              <img
                src="/images/login-gold-backdrop.jpg"
                alt=""
                className={styles.backdropImg}
                loading="eager"
                decoding="async"
              />
              <div className={styles.backdropScrim} />

              {spec.showcaseKind === 'phone' ? (
                <div className={styles.phoneStage}>
                  <div className={styles.phoneScaler}>
                    <HeroPhoneIMessage
                      roleKey={spec.showcaseRole}
                      reducedMotion={reducedMotion}
                      showIMessageApps
                      hideComposer
                    />
                  </div>
                </div>
              ) : (
                <div className={styles.workspaceStage}>
                  <div className={styles.workspaceWindow}>
                    <div className={styles.workspaceScaled}>
                      <Suspense
                        fallback={<div className={styles.loadingFallback} aria-hidden="true" />}
                      >
                        <EmbeddedActualWorkspace
                          stakeholderRole={spec.showcaseRole}
                          activeIdx={activeRoomIdx}
                          demoBeat={0}
                          demoPlaying={false}
                          approvedKeys={approvedKeys}
                          customPromptsByTab={EMPTY_PROMPTS}
                          philReplyOpen={philReplyOpen}
                          hidePreviewChrome
                          onSelectRoomIdx={handleSelectRoomIdx}
                          onTakeOver={NOOP}
                          onApproveCard={handleApproveCard}
                          onBuildCustomCard={NOOP}
                          onTogglePhilReply={setPhilReplyOpen}
                        />
                      </Suspense>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {slug !== 'nonprofits' ? (
          <section className={styles.recordSection} aria-labelledby="solution-record-heading">
            <div className={styles.inner}>
              <h2 id="solution-record-heading" className={styles.recordHeading}>
                {spec.pillarsHeading}
              </h2>
              <div className={styles.recordList}>
                {spec.pillars.map((pillar) => (
                  <article key={pillar.title} className={styles.recordItem}>
                    <h3 className={styles.recordTitle}>{pillar.title}</h3>
                    <p className={styles.recordBody}>{pillar.body}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {/* Flipped order: Governed in Practice first (steps on LEFT, editorial title on RIGHT) */}
        <section className={styles.workflowSection}>
          <div className={styles.inner}>
            <div className={styles.workflowGridFlipped}>
              <div className={styles.stepsList}>
                {spec.workflowSteps.map((step) => (
                  <div key={step.step} className={styles.stepRow}>
                    <div className={styles.stepNum}>{step.step}</div>
                    <div>
                      <h3 className={styles.stepTitle}>{step.title}</h3>
                      <p className={styles.stepDetail}>{step.detail}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className={styles.workflowCopy}>
                <div className={styles.eyebrow}>{spec.workflowEyebrow}</div>
                <h2 className={styles.workflowTitle}>{spec.workflowTitle}</h2>
                <p className={styles.workflowSub}>{spec.workflowSub}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Flipped Harvey Showcase: live Mind Light UI preview on LEFT, hairline accordion on RIGHT */}
        <SolutionHarveyShowcase slug={slug} />

        <section className={styles.otherSection}>
          <div className={styles.inner}>
            <div className={styles.eyebrow}>EXPLORE OTHER SOLUTIONS</div>
            <div className={styles.otherGrid}>
              {otherSolutions.map((other) => (
                <Link key={other.slug} to={`/solutions/${other.slug}`} className={styles.otherCard}>
                  <div>
                    <div className={styles.otherTitle}>{other.navTitle}</div>
                    <div className={styles.otherSub}>{other.navSub}</div>
                  </div>
                  <ArrowRight size={18} color="#8f6b21" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>
        </section>

        <SolutionFaqSection slug={slug} />
      </main>

      <LandingClosingSection
        onOpenSchedule={openCalendly}
        onPrefetchSchedule={prefetchCalendly}
        reducedMotion={reducedMotion}
      />
    </div>
  );
}
