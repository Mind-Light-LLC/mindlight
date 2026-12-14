/**
 * The dossier-split and action-queue bodies. A dossier row selects through `onSelectItem`
 * and the detail pane beside it shows the selected record, with Phil's cited answer when
 * there is one. A queue row's buttons call `onAction` with the row's id; a governed write
 * declares `confirm`, so the human says yes before anything moves.
 */
import { ClampText, ExpandedActionButton, type ExpandedAct } from './expandedParts';
import type { ActionQueueModel, DossierSplitModel } from './expandedTypes';
import base from './expandedBodies.module.css';
import panels from './expandedPanels.module.css';

const styles = { ...base, ...panels };

export function DossierSplitBody({
  model,
  act,
  onSelectItem,
}: {
  model: DossierSplitModel;
  act: ExpandedAct;
  onSelectItem?: (itemId: string) => void;
}) {
  const { detail } = model;
  return (
    <div className={styles.dossier} data-testid="expanded-dossier-split">
      <nav className={styles.dossierList} aria-label={model.listTitle}>
        <ClampText className={styles.eyebrow} text={model.listTitle} slot="eyebrow" />
        {model.items.map((item) => {
          const selected = item.id === model.selectedId;
          return (
            <button
              key={item.id}
              type="button"
              className={
                selected ? `${styles.dossierRow} ${styles.dossierRowOn}` : styles.dossierRow
              }
              aria-current={selected || undefined}
              data-stencil-bubble=""
              onClick={() => onSelectItem?.(item.id)}
            >
              <span className={styles.rowText}>
                <ClampText className={styles.rowTitle} text={item.title} slot="rowTitle" />
                <span className={styles.subClamp}>{item.sub}</span>
              </span>
              <ClampText className={styles.badge} text={item.badge} slot="chip" />
            </button>
          );
        })}
      </nav>
      {detail ? (
        <section className={styles.dossierDetail} aria-label={detail.title}>
          <ClampText className={styles.eyebrow} text={detail.eyebrow} slot="eyebrow" />
          <h3 className={styles.previewTitle}>{detail.title}</h3>
          <p className={styles.subClamp}>{detail.subtitle}</p>
          <dl className={styles.pairs}>
            {detail.pairs.map((p) => (
              <div key={p.label} className={styles.pair} data-stencil-bubble="">
                <dt>{p.label}</dt>
                <dd>{p.value}</dd>
              </div>
            ))}
          </dl>
          {detail.chat ? (
            <div className={styles.chat}>
              <div className={styles.chatUser} data-stencil-bubble="">
                <span className={styles.chatMeta}>{detail.chat.userMeta}</span>
                <span>{detail.chat.userMessage}</span>
              </div>
              <div className={styles.chatPhil} data-stencil-bubble="">
                <span>{detail.chat.philMessage}</span>
                <span className={styles.citations}>
                  {detail.chat.citations.map((c) => (
                    <ClampText key={c} className={styles.tag} text={c} slot="chip" />
                  ))}
                </span>
              </div>
            </div>
          ) : null}
          <div className={styles.actionsRow}>
            {detail.actions.map((action) => (
              <ExpandedActionButton
                key={action.id}
                action={action}
                itemId={model.selectedId ?? undefined}
                onAction={act}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export function ActionQueueBody({ model, act }: { model: ActionQueueModel; act: ExpandedAct }) {
  return (
    <div data-testid="expanded-action-queue">
      {model.kpis.length ? (
        <div className={`${styles.bodyPad} ${styles.kpiStrip}`}>
          {model.kpis.map((k) => (
            <div key={k.label} className={styles.metricTile} data-stencil-bubble="">
              <ClampText className={styles.metricLabel} text={k.label} slot="eyebrow" />
              <span className={styles.metricValue}>{k.value}</span>
              {k.delta ? <span className={styles.metricDelta}>{k.delta}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
      <ul className={styles.queue}>
        {model.rows.map((row) => (
          <li key={row.id} className={styles.queueRow} data-stencil-bubble="">
            <span className={styles.rowText}>
              <ClampText className={styles.rowTitle} text={row.primary} slot="rowTitle" />
              <span className={styles.subClamp}>{row.secondary}</span>
            </span>
            <ClampText className={styles.badge} text={row.chip} slot="chip" />
            <span className={styles.amountCell}>
              <span className={styles.amount}>{row.amount}</span>
              {row.amountSub ? <span className={styles.amountSub}>{row.amountSub}</span> : null}
            </span>
            <span className={styles.rowActions}>
              {row.handoffNote ? (
                <ClampText className={styles.tag} text={row.handoffNote} slot="eyebrow" />
              ) : null}
              {row.actions.map((action) => (
                <ExpandedActionButton
                  key={action.id}
                  action={action}
                  itemId={row.id}
                  onAction={act}
                />
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
