/**
 * The creator-studio and media-gallery bodies. A studio field's options are chips that
 * report `{ groupId: field.id, chipId }`; the live preview beside them is drawn from the
 * model. Gallery tiles and studio buttons call `onAction`, never write themselves.
 */
import {
  ClampText,
  ExpandedActionButton,
  ExpandedChipRow,
  type ExpandedAct,
} from './expandedParts';
import type { CreatorStudioModel, ExpandedChipEvent, MediaGalleryModel } from './expandedTypes';
import base from './expandedBodies.module.css';
import panels from './expandedPanels.module.css';

const styles = { ...base, ...panels };

export function CreatorStudioBody({
  model,
  act,
  onSelectChip,
}: {
  model: CreatorStudioModel;
  act: ExpandedAct;
  onSelectChip?: (event: ExpandedChipEvent) => void;
}) {
  const { preview } = model;
  return (
    <div className={`${styles.bodyPad} ${styles.studio}`} data-testid="expanded-creator-studio">
      <div className={styles.studioFields}>
        {model.fields.map((field) => (
          <div key={field.id} className={styles.studioField}>
            <ClampText className={styles.eyebrow} text={field.label} slot="eyebrow" />
            <ExpandedChipRow
              groupId={field.id}
              group={{ chips: field.options, activeId: field.activeId }}
              label={field.label}
              onSelect={onSelectChip}
            />
          </div>
        ))}
        <div className={styles.actionsRow}>
          {model.actions.map((action) => (
            <ExpandedActionButton key={action.id} action={action} onAction={act} />
          ))}
        </div>
      </div>
      <article className={styles.preview} data-stencil-bubble="">
        {preview.imageUrl ? (
          <img className={styles.previewImage} src={preview.imageUrl} alt="" />
        ) : null}
        <div className={styles.previewBody}>
          <ClampText className={styles.tag} text={preview.tag} slot="chip" />
          <h3 className={styles.previewTitle}>{preview.title}</h3>
          <p className={styles.subClamp}>{preview.subtitle}</p>
          <dl className={styles.pairs}>
            {preview.facts.map((f) => (
              <div key={f.label} className={styles.pair} data-stencil-bubble="">
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </article>
    </div>
  );
}

export function MediaGalleryBody({ model, act }: { model: MediaGalleryModel; act: ExpandedAct }) {
  return (
    <div className={`${styles.bodyPad} ${styles.gallery}`} data-testid="expanded-media-gallery">
      {model.items.map((item) => (
        <article key={item.id} className={styles.galleryTile} data-stencil-bubble="">
          {item.imageUrl ? (
            <img className={styles.galleryImage} src={item.imageUrl} alt="" />
          ) : (
            <div className={styles.galleryImage} aria-hidden="true" />
          )}
          <div className={styles.galleryBody}>
            <ClampText className={styles.eyebrow} text={item.eyebrow} slot="eyebrow" />
            <h3 className={styles.clamp2}>{item.title}</h3>
            <span className={styles.subClamp}>{item.meta}</span>
            <div className={styles.cardFoot}>
              <span className={styles.amount}>{item.metric}</span>
              <ExpandedActionButton action={item.action} itemId={item.id} onAction={act} />
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
