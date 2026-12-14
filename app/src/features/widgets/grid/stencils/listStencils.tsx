/**
 * The stencils that list items: actions (things waiting on someone), feed (what changed,
 * newest first) and roster (people or organisations with a status chip). Each row opens
 * the card's pop-up at its item. A summary face draws the count and no rows, and a
 * confirmed zero is said in the model's own words.
 */
import { countText, rowCapacity } from './stencilLayout';
import {
  StencilAvatar,
  StencilButton,
  StencilChip,
  StencilFeedAvatar,
  StencilFeedBrief,
  StencilFigure,
  StencilLine,
  StencilList,
  StencilRow,
  StencilShell,
  StencilTile,
  StencilTime,
  StencilZero,
  SUMMARY_LINE,
} from './stencilParts';
import type { ActionsModel, FeedModel, RosterModel, StencilProps } from './stencilTypes';
import styles from './stencils.module.css';

/** actions: how many things wait, and the first of them, each opening that item. */
export function ActionsStencil({ model, view, icon, open }: StencilProps<ActionsModel>) {
  const zero = model.total === 0;
  const summary = view.visibility === 'summary';
  const total = countText(model.total);
  return (
    <StencilShell
      kind="actions"
      view={view}
      head={
        <StencilFigure
          value={{ display: total, unit: model.unit, zero }}
          large={view.sizeClass === 'large'}
        />
      }
      body={
        zero ? (
          <StencilZero>{model.zeroLine}</StencilZero>
        ) : summary ? (
          <StencilLine>{SUMMARY_LINE}</StencilLine>
        ) : (
          <StencilList label={`${total} ${model.unit}`}>
            {model.items.slice(0, rowCapacity(view)).map((item) => (
              <StencilRow
                key={item.id}
                title={item.title}
                detail={item.detail}
                lead={<StencilTile icon={item.icon ?? icon} />}
                trail={item.status ? <StencilChip status={item.status} /> : undefined}
                target={{ item: item.id }}
                open={open}
              />
            ))}
          </StencilList>
        )
      }
      foot={zero || summary ? undefined : <StencilButton action={model.action} open={open} />}
    />
  );
}

/** feed: what changed, newest first, each row with its time. */
export function FeedStencil({ model, view, icon, open }: StencilProps<FeedModel>) {
  const count = model.entries.length;
  const summary = view.visibility === 'summary';
  if (summary || count === 0) {
    return (
      <StencilShell
        kind="feed"
        view={view}
        stack
        head={
          <StencilFigure
            value={{ display: countText(count), unit: `changes ${model.span}`, zero: count === 0 }}
          />
        }
        body={
          count === 0 ? (
            <StencilZero>{model.zeroLine}</StencilZero>
          ) : (
            <StencilLine>{SUMMARY_LINE}</StencilLine>
          )
        }
      />
    );
  }
  const newest = [...model.entries].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const hasBriefHeader = Boolean(model.brief || (model.split && model.split.length > 0));
  const seenActors = new Set<string>();
  const uniqueActors: { actor: NonNullable<(typeof newest)[number]['actor']>; color?: string }[] =
    [];
  for (const entry of newest) {
    if (entry.actor && !seenActors.has(entry.actor.name)) {
      seenActors.add(entry.actor.name);
      uniqueActors.push({ actor: entry.actor, color: entry.disciplineColor });
    }
  }
  // When a brief + split bar replaces the footer action button, the vertical budget balances out.
  const briefHeight = hasBriefHeader && model.action ? 48 : 0;
  return (
    <StencilShell
      kind="feed"
      view={view}
      stack={hasBriefHeader || undefined}
      head={
        hasBriefHeader ? (
          <StencilFeedBrief brief={model.brief} split={model.split} actors={uniqueActors} />
        ) : undefined
      }
      body={
        <StencilList label={`Changes ${model.span}, newest first`}>
          {newest.slice(0, rowCapacity(view, briefHeight, false)).map((entry) => (
            <StencilRow
              key={entry.id}
              title={entry.title}
              detail={entry.detail}
              spoken={entry.disciplineLabel}
              lead={
                entry.actor ? (
                  <StencilFeedAvatar actor={entry.actor} disciplineColor={entry.disciplineColor} />
                ) : (
                  <StencilTile icon={icon} />
                )
              }
              trail={<StencilTime at={entry.at}>{entry.when}</StencilTime>}
              target={{ item: entry.id }}
              open={open}
            />
          ))}
        </StencilList>
      }
      foot={model.action ? <StencilButton action={model.action} open={open} /> : undefined}
    />
  );
}

/** roster: people or organisations, each with a status chip. */
export function RosterStencil({ model, view, open }: StencilProps<RosterModel>) {
  const zero = model.total === 0;
  const summary = view.visibility === 'summary';
  const total = countText(model.total);
  return (
    <StencilShell
      kind="roster"
      view={view}
      head={
        <StencilFigure
          value={{ display: total, unit: model.unit, zero }}
          large={view.sizeClass === 'large'}
        />
      }
      body={
        zero ? (
          <StencilZero>{model.zeroLine}</StencilZero>
        ) : summary ? (
          <>
            <span className={styles.chips}>
              {model.byStatus.map((status) => (
                <StencilChip
                  key={status.label}
                  status={{
                    label: `${countText(status.count)} ${status.label}`,
                    tone: status.tone,
                  }}
                />
              ))}
            </span>
            {view.sizeClass === '1x1' ? null : <StencilLine>{SUMMARY_LINE}</StencilLine>}
          </>
        ) : (
          <StencilList label={`${total} ${model.unit}`}>
            {model.members.slice(0, rowCapacity(view)).map((member) => (
              <StencilRow
                key={member.id}
                title={member.title}
                detail={member.detail}
                lead={<StencilAvatar name={member.title} kind={member.kind} />}
                trail={<StencilChip status={member.status} />}
                target={{ item: member.id }}
                open={open}
              />
            ))}
          </StencilList>
        )
      }
      foot={zero || summary ? undefined : <StencilButton action={model.action} open={open} />}
    />
  );
}
