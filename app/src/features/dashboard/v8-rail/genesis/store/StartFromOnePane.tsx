import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { RecordSetKey, StorePacksState, WorkspacePack } from './packModel';
import { PackPreview } from './PackPreview';
import { PackRow } from './PackRow';
import { PackSearch } from './PackSearch';
import { SectionLabel } from './SectionLabel';
import { STORE_COPY } from './storeCopy';
import { filterPacks, mappingSentence } from './storeFormat';
import { StoreFooter } from './StoreFooter';
import { proposeListMapping, type ListMapping, type StoreRestriction } from './storeMapping';
import {
  NoSearchMatchState,
  NothingSelectedState,
  SharedEmptyState,
  SharedErrorState,
  SharedLoadingState,
  SharedRestrictedState,
} from './StorePaneStates';
import styles from './storePane.module.css';

export interface StartFromOnePaneProps {
  mindLight: readonly WorkspacePack[];
  shared: StorePacksState;
  availableRecordSets: readonly RecordSetKey[];
  restriction: StoreRestriction | null;
  initialSelectedId?: string | null;
  onUse: (pack: WorkspacePack, mapping: readonly ListMapping[]) => void;
  onPreviewCards?: (pack: WorkspacePack) => void;
  now?: Date;
}

export function StartFromOnePane({
  mindLight,
  shared,
  availableRecordSets,
  restriction,
  initialSelectedId = null,
  onUse,
  onPreviewCards,
  now,
}: StartFromOnePaneProps) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const listAreaRef = useRef<HTMLDivElement>(null);

  const rawSharedPacks = useMemo(
    () => (restriction === null && shared.status === 'ready' ? shared.packs : []),
    [restriction, shared],
  );

  const filtered = useMemo(
    () => filterPacks(mindLight, rawSharedPacks, query),
    [mindLight, rawSharedPacks, query],
  );

  const visiblePacks = useMemo(
    () => [...filtered.mindLight, ...filtered.shared],
    [filtered.mindLight, filtered.shared],
  );

  const selectedPack = useMemo(() => {
    if (visiblePacks.length === 0) return null;
    const match = selectedId ? visiblePacks.find((pack) => pack.id === selectedId) : undefined;
    return match ?? visiblePacks[0];
  }, [selectedId, visiblePacks]);

  const mapping = useMemo(
    () => (selectedPack ? proposeListMapping(selectedPack, availableRecordSets) : []),
    [selectedPack, availableRecordSets],
  );

  const disabledReason = selectedPack?.requires
    ? STORE_COPY.cannotBuild(selectedPack.name, selectedPack.requires)
    : null;

  const sentence = selectedPack
    ? mappingSentence(mapping, selectedPack.lists.length)
    : STORE_COPY.nothingSelected;

  const hasQuery = query.trim().length > 0;
  const noMatches = hasQuery && visiblePacks.length === 0;

  const handleListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = Array.from(
      listAreaRef.current?.querySelectorAll<HTMLButtonElement>('button[data-pack-id]') ?? [],
    );
    if (buttons.length === 0) return;
    const activeIndex = buttons.findIndex((button) => button === document.activeElement);
    if (activeIndex === -1) return;
    event.preventDefault();
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = (activeIndex + delta + buttons.length) % buttons.length;
    buttons[nextIndex]?.focus();
  };

  const handleClearSearch = () => {
    setQuery('');
    searchRef.current?.focus();
  };

  return (
    <div className={styles.pane} data-testid="genesis-store-pane">
      <div className={styles.columns}>
        <div ref={listAreaRef} className={styles.leftCol} onKeyDown={handleListKeyDown}>
          <PackSearch
            value={query}
            onChange={setQuery}
            resultCount={filtered.totalCount}
            inputRef={searchRef}
          />

          {noMatches ? (
            <NoSearchMatchState query={query.trim()} onClear={handleClearSearch} />
          ) : (
            <>
              {filtered.mindLight.length > 0 ? (
                <div className={styles.group} role="group" aria-labelledby="store-group-mindlight">
                  <SectionLabel
                    id="store-group-mindlight"
                    label={STORE_COPY.groupMindLight}
                    count={String(filtered.mindLight.length)}
                  />
                  <ul className={styles.packList}>
                    {filtered.mindLight.map((pack) => (
                      <PackRow
                        key={pack.id}
                        pack={pack}
                        selected={selectedPack?.id === pack.id}
                        onSelect={setSelectedId}
                      />
                    ))}
                  </ul>
                </div>
              ) : null}

              {restriction !== null ? (
                <SharedRestrictedState />
              ) : shared.status === 'loading' ? (
                <div className={styles.group}>
                  <SectionLabel label={STORE_COPY.groupShared} bordered />
                  <SharedLoadingState />
                </div>
              ) : shared.status === 'error' ? (
                <div className={styles.group}>
                  <SectionLabel label={STORE_COPY.groupShared} bordered />
                  <SharedErrorState onRetry={shared.retry} />
                </div>
              ) : shared.packs.length === 0 ? (
                !hasQuery ? (
                  <SharedEmptyState />
                ) : null
              ) : filtered.shared.length > 0 ? (
                <div className={styles.group} role="group" aria-labelledby="store-group-shared">
                  <SectionLabel
                    id="store-group-shared"
                    label={STORE_COPY.groupShared}
                    count={String(filtered.shared.length)}
                    bordered
                  />
                  <ul className={`${styles.packList} ${styles.packListShared}`}>
                    {filtered.shared.map((pack) => (
                      <PackRow
                        key={pack.id}
                        pack={pack}
                        selected={selectedPack?.id === pack.id}
                        onSelect={setSelectedId}
                      />
                    ))}
                  </ul>
                  {shared.truncated ? (
                    <p className={styles.truncatedNote}>{STORE_COPY.truncated}</p>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </div>

        <div className={styles.rightCol}>
          {selectedPack ? (
            <>
              <span role="status" className={styles.srOnly}>
                {STORE_COPY.srShowingPack(selectedPack.name)}
              </span>
              <PackPreview
                pack={selectedPack}
                mapping={mapping}
                previewExpanded={previewExpanded}
                now={now}
              />
            </>
          ) : (
            <NothingSelectedState />
          )}
        </div>
      </div>

      <StoreFooter
        sentence={sentence}
        hasSelection={selectedPack !== null}
        canUse={selectedPack !== null && disabledReason === null}
        disabledReason={disabledReason}
        previewExpanded={previewExpanded}
        accentColorId={selectedPack?.colorId ?? null}
        onPreviewCards={() => {
          if (!selectedPack) return;
          setPreviewExpanded((prev) => !prev);
          onPreviewCards?.(selectedPack);
        }}
        onUse={() => {
          if (!selectedPack || disabledReason !== null) return;
          onUse(selectedPack, mapping);
        }}
      />
    </div>
  );
}
