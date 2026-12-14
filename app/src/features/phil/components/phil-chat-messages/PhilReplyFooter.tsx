import { usePhilAutonomyLevel } from '../../hooks/usePhilAutonomyLevel';
import { PhilInlineCitations } from './PhilInlineCitations';
import {
  PHIL_REPLY_PERMISSION_COPY,
  buildPhilReplyFooter,
  replyFooterNeedsAutonomy,
} from './philReplyFooterModel';
import type { PhilRenderableMessage } from './philAssistantMessageRenderTypes';
import styles from './philReplyFooter.module.css';

export interface PhilReplyFooterProps {
  msg: PhilRenderableMessage;
  nonprofitId?: string | null;
}

/**
 * Slot 5 of a settled reply behind `phil.reply_footer`: the record pills the
 * answer used (the same named, grouped pills as the source line) and one chip
 * saying what Phil may do here. Renders nothing for a reply that used no
 * sources and staged nothing. The autonomy level is read only when a write ran
 * on this turn, since only "Auto" depends on it.
 */
export function PhilReplyFooter({ msg, nonprofitId }: PhilReplyFooterProps) {
  const level = usePhilAutonomyLevel(nonprofitId, replyFooterNeedsAutonomy(msg));
  const footer = buildPhilReplyFooter(msg, level);
  if (!footer) return null;
  const copy = PHIL_REPLY_PERMISSION_COPY[footer.permission];
  return (
    <div className={styles.footer} data-testid="phil-reply-footer">
      {footer.sources.length > 0 ? <PhilInlineCitations citations={footer.sources} /> : null}
      <span
        className={styles.permission}
        data-permission={footer.permission}
        data-testid="phil-reply-permission"
        title={copy.sentence}
      >
        <span className="sr-only">What Phil may do here: </span>
        {copy.label}
        <span className="sr-only">. {copy.sentence}</span>
      </span>
    </div>
  );
}
