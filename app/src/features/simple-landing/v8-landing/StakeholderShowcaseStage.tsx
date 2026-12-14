import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, SlidersHorizontal, X } from 'lucide-react';
import {
  CARD_SIZE_SPANS,
  ROLE_DOOR_DESCRIPTORS,
  STAKEHOLDER_CARD_CATALOG,
  type CardSizeSpan,
  type StakeholderRoomDefinition,
} from '@api';
import {
  PhilPillBar,
  StakeholderPhilActionHost,
  WorkspacePhilSignalsProvider,
  askPhilFromStakeholderSurface,
  getStakeholderPillPlaceholder,
  openPhilCitation,
} from '@features/phil';
import { V8Pill } from '@features/widgets';
import { PHIL_LAYER_VARS, PHIL_REPLY_BUBBLE_STYLE } from './embeddedStageStyles';
import { ShowcaseCardPopupModal, ShowcaseGenesisModal } from './StakeholderShowcaseOverlays';
import { ShowcaseSvgChart, StakeholderShowcaseRail } from './StakeholderShowcaseParts';
import {
  SHOWCASE_ROLE_PROFILES,
  STAKEHOLDER_SHOWCASE_TABS,
  buildShowcaseRoomCards,
  createCustomShowcaseRoom,
  getShowcaseMetric,
  type NonDefaultStakeholderKind,
} from './stakeholderShowcaseData';
import styles from './stakeholderShowcase.module.css';

const SPAN_CLASS: Readonly<Record<CardSizeSpan, string>> = {
  '1x1': styles.span1x1,
  '2x1': styles.span2x1,
  '2x2': styles.span2x2,
  '4x1': styles.span4x1,
};

const EMPTY_ROOMS: readonly StakeholderRoomDefinition[] = [];
const NOOP = () => undefined;

export interface StakeholderShowcaseStageProps {
  role: NonDefaultStakeholderKind;
}

export function StakeholderShowcaseStage({ role }: StakeholderShowcaseStageProps): JSX.Element {
  const catalogEntry = STAKEHOLDER_CARD_CATALOG[role];
  const profile = SHOWCASE_ROLE_PROFILES[role];
  const door = ROLE_DOOR_DESCRIPTORS[role];
  const roleTab =
    STAKEHOLDER_SHOWCASE_TABS.find((t) => t.kind === role) ?? STAKEHOLDER_SHOWCASE_TABS[1];

  const [activeRoomKey, setActiveRoomKey] = useState('home');
  const [moreOpen, setMoreOpen] = useState(false);
  const [arranging, setArranging] = useState(false);
  const [genesisOpen, setGenesisOpen] = useState(false);
  const [openCardKey, setOpenCardKey] = useState<string | null>(null);
  const [philReplyOpen, setPhilReplyOpen] = useState(false);
  const [approvedKeys, setApprovedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [spanOverrides, setSpanOverrides] = useState<Record<string, CardSizeSpan>>({});
  const [customRoomsByRole, setCustomRoomsByRole] = useState<
    Record<string, readonly StakeholderRoomDefinition[]>
  >({});

  useEffect(() => {
    setActiveRoomKey(STAKEHOLDER_CARD_CATALOG[role].primaryRooms[0]?.key ?? 'home');
    setMoreOpen(false);
    setOpenCardKey(null);
    setPhilReplyOpen(false);
  }, [role]);

  const customRooms = customRoomsByRole[role] ?? EMPTY_ROOMS;
  const primaryRooms = useMemo(
    () => [...catalogEntry.primaryRooms, ...customRooms],
    [catalogEntry.primaryRooms, customRooms],
  );
  const moreRooms = catalogEntry.moreRooms;
  const resolvedCards = useMemo(
    () => buildShowcaseRoomCards(role, activeRoomKey, spanOverrides, customRooms),
    [activeRoomKey, customRooms, role, spanOverrides],
  );
  const activeRoomDef =
    primaryRooms.find((r) => r.key === activeRoomKey) ??
    moreRooms.find((r) => r.key === activeRoomKey) ??
    primaryRooms[0];
  const openCardResolved = resolvedCards.find((c) => c.definition.key === openCardKey) ?? null;
  const openCardMetric = openCardResolved
    ? getShowcaseMetric(role, openCardResolved.definition.key)
    : null;

  return (
    <WorkspacePhilSignalsProvider nonprofitId={`showcase-${role}`}>
      <div
        data-ml-scene="morning"
        data-v8-shell="true"
        data-testid={`stakeholder-stage-${role}`}
        className={styles.stageShell}
      >
        <StakeholderShowcaseRail
          roleLabel={roleTab.label}
          profile={profile}
          primaryRooms={primaryRooms}
          moreRooms={moreRooms}
          activeRoomKey={activeRoomKey}
          moreOpen={moreOpen}
          onSelectRoom={setActiveRoomKey}
          onToggleMore={() => setMoreOpen((prev) => !prev)}
          onOpenGenesis={() => setGenesisOpen(true)}
          onOpenCitedMemory={() => setPhilReplyOpen(true)}
        />

        <div className={styles.stageMain}>
          <header className={styles.stageHeader}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase' }}>
                {profile.scopeBadge} ·{' '}
                {door.bootstrapMode === 'fast_principal_provision' ? '30-sec setup' : 'EIN claim'}
              </div>
              <h3 style={{ margin: '2px 0 0', fontSize: 20, fontWeight: 800 }}>
                {activeRoomDef?.label ?? catalogEntry.label}
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12.5 }}>{door.summary}</p>
            </div>
            <div className={styles.rowBetween}>
              <button
                type="button"
                aria-pressed={arranging}
                className={styles.actionBtn}
                onClick={() => setArranging((prev) => !prev)}
              >
                <SlidersHorizontal size={13} aria-hidden="true" />
                <span>{arranging ? 'Done arranging' : 'Arrange'}</span>
              </button>
              <a href={roleTab.signupHref} className={styles.roleCtaLink}>
                <span>{roleTab.ctaLabel}</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </div>
          </header>

          <div className={styles.snapGrid} data-testid="showcase-card-grid">
            {resolvedCards.map(({ definition: card, sizeSpan }) => {
              const metric = getShowcaseMetric(role, card.key);
              const isApproved = approvedKeys.has(`${role}:${card.key}`);
              return (
                <article
                  key={card.key}
                  data-card-key={card.key}
                  data-card-span={sizeSpan}
                  className={`${styles.cardTile} ${SPAN_CLASS[sizeSpan]}`}
                >
                  <button
                    type="button"
                    aria-label={`Open ${card.title}`}
                    className={styles.cardBtn}
                    onClick={() => setOpenCardKey(card.key)}
                  >
                    <div className={styles.rowBetween}>
                      <strong style={{ fontSize: 12.5 }}>{card.title}</strong>
                      <V8Pill tone={isApproved || metric.pillTone === 'ok' ? 'ok' : 'warn'}>
                        {isApproved ? 'Verified' : metric.pill}
                      </V8Pill>
                    </div>
                    <div>
                      <span className={styles.cardBigNumber}>{metric.stat}</span>
                      <span className={styles.cardUnit}>{metric.unit}</span>
                    </div>
                    <div style={{ fontSize: 11.5, lineHeight: 1.35 }}>{metric.summary}</div>
                    <ShowcaseSvgChart metric={metric} />
                  </button>

                  {arranging ? (
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {CARD_SIZE_SPANS.map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          aria-pressed={sizeSpan === sp}
                          className={styles.actionBtn}
                          onClick={() => setSpanOverrides((prev) => ({ ...prev, [card.key]: sp }))}
                        >
                          {sp}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <button
                    type="button"
                    className={styles.cardProvenanceBtn}
                    onClick={() =>
                      openPhilCitation(
                        metric.citationToken,
                        metric.citationTable,
                        metric.citationFields,
                        metric.stagedAction.recordUpdatedAtIso,
                      )
                    }
                  >
                    {card.source}
                  </button>
                </article>
              );
            })}
          </div>
        </div>

        <div
          data-isl-scene="morning"
          style={{ ...PHIL_LAYER_VARS, ['--isl-workspace-accent' as string]: roleTab.accent }}
        >
          {philReplyOpen ? (
            <div style={PHIL_REPLY_BUBBLE_STYLE} role="status">
              <div className={styles.rowBetween} style={{ marginBottom: 4 }}>
                <strong style={{ fontSize: 11.5 }}>
                  Phil · Cited from {profile.principalName} scope
                </strong>
                <button
                  type="button"
                  aria-label="Dismiss Phil reply"
                  onClick={() => setPhilReplyOpen(false)}
                  style={{ border: 0, background: 'transparent', cursor: 'pointer' }}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
              <p style={{ margin: 0, lineHeight: 1.45 }}>{profile.philAnswer}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {profile.philCitations.map((cite) => (
                  <button
                    key={cite}
                    type="button"
                    className={styles.actionBtn}
                    onClick={() =>
                      openPhilCitation(cite, 'bilateral_workspace_grants', [
                        { label: 'Principal', value: profile.principalName },
                        { label: 'Scope', value: profile.scopeBadge },
                      ])
                    }
                  >
                    [{cite}]
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <PhilPillBar
            hidden={arranging}
            chip={{ kind: 'attention', orbState: 'attention', label: roleTab.label }}
            reaction={null}
            placeholder={getStakeholderPillPlaceholder(role) || profile.philPlaceholder}
            voice={{ available: false, isArmed: false, toggle: NOOP }}
            onOpen={() => setPhilReplyOpen(true)}
            onSend={(text) => {
              askPhilFromStakeholderSurface(text || profile.philPlaceholder, activeRoomKey);
              setPhilReplyOpen(true);
            }}
            onOrbReact={NOOP}
          />
        </div>

        <ShowcaseCardPopupModal
          card={openCardResolved?.definition ?? null}
          metric={openCardMetric}
          roleTab={roleTab}
          approved={
            openCardResolved
              ? approvedKeys.has(`${role}:${openCardResolved.definition.key}`)
              : false
          }
          onApprove={(cardKey) =>
            setApprovedKeys((prev) => new Set(prev).add(`${role}:${cardKey}`))
          }
          onAskPhil={(cardTitle) => {
            askPhilFromStakeholderSurface(`Explain ${cardTitle}`, openCardResolved?.definition.key);
            setPhilReplyOpen(true);
          }}
          onClose={() => setOpenCardKey(null)}
        />

        <ShowcaseGenesisModal
          isOpen={genesisOpen}
          profile={profile}
          onClose={() => setGenesisOpen(false)}
          onAddWorkspace={(label, mode) => {
            const nextRoom = createCustomShowcaseRoom(label, mode);
            setCustomRoomsByRole((prev) => ({
              ...prev,
              [role]: [...(prev[role] ?? []), nextRoom],
            }));
            setActiveRoomKey(nextRoom.key);
          }}
        />

        <StakeholderPhilActionHost
          workspaceScopeId={`showcase-${role}`}
          principalName={profile.principalName}
        />
      </div>
    </WorkspacePhilSignalsProvider>
  );
}
