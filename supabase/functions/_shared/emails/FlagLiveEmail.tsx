import * as React from 'react';
import { Link, Text } from '@react-email/components';

import { BaseLayout, EmailButton, EmailHeading, EmailText, HighlightBox } from './BaseLayout.tsx';

/**
 * The reporter hears that their flag is live (docs/engineering/FLAG_IT_PROGRAM.md
 * section 2 hop 13, section 5, and frame F of the mockup; T424). Sent by the
 * outbox dispatcher's flag_live_email reaction the moment a production land
 * stamps a flag Live.
 *
 * Everything in it is in the reporter's words: their line quoted back, the
 * severity word they chose, the day they flagged it, the day the fix went live,
 * and the two answers only they can give. Nothing names a file, a path, a
 * release or a person on our side; the mail is signed by the team (section 8,
 * call 3 is Dishant's to make).
 *
 * PII: the reporter's own line and two dates. Never another organization's name,
 * never a count of who else hit it.
 */
export interface FlagLiveEmailProps {
  /** The reporter's one line, quoted back whole. */
  line: string;
  /** The severity in their words: I'm stuck, I can work around it, Small thing, An idea. */
  severityWord: string;
  /** The day they flagged it, already formatted for reading. */
  flaggedOn: string;
  /** The day the fix went live, already formatted for reading. */
  liveOn: string;
  /** That fixed it: the workspace link that opens their flags with this one ready to close. */
  fixedUrl: string;
  /** Still happening: the same door, with the reopen ready. */
  stillUrl: string;
  /** The changelog credit they asked for when they flagged it. Default is no name. */
  creditOptIn: boolean;
}

/** The subject keeps this much of the line, so it stays readable on a phone. */
export const SUBJECT_LINE_CHARS = 60;

/**
 * The first characters of the reporter's line on one line. When it is cut, it
 * ends on a whole word (a line that is one long word keeps the hard cut) and
 * the three dots sit inside the budget, the Slack payload's clip rule.
 */
export function subjectLine(line: unknown): string {
  const flat = typeof line === 'string' ? line.replace(/\s+/g, ' ').trim() : '';
  if (flat.length <= SUBJECT_LINE_CHARS) return flat;
  const head = flat.slice(0, SUBJECT_LINE_CHARS - 3);
  const wordEnd = flat[head.length] === ' ' ? head.length : head.lastIndexOf(' ');
  return `${(wordEnd > 0 ? head.slice(0, wordEnd) : head).replace(/[\s,;:.]+$/, '')}...`;
}

/** The subject is their own words, so the mail is recognisable in a full inbox. */
export function flagLiveSubject(props: FlagLiveEmailProps): string {
  return `Your flag is live: ${subjectLine(props.line)}`;
}

export function FlagLiveEmail({
  line,
  severityWord,
  flaggedOn,
  liveOn,
  fixedUrl,
  stillUrl,
  creditOptIn,
}: FlagLiveEmailProps) {
  // `renderByName` hands templates an untyped JSON object and `email export`
  // renders every template with no props at all, so every field is read as if
  // it could be absent (the TeamInviteEmail rule).
  const said = typeof line === 'string' ? line.trim() : '';
  const word = typeof severityWord === 'string' && severityWord ? severityWord : 'Small thing';
  return (
    <BaseLayout previewText="A fix for the thing you flagged is live. Tell us if it worked.">
      <EmailHeading>The thing you flagged is live.</EmailHeading>
      <EmailText>On {flaggedOn} you told us:</EmailText>
      <HighlightBox>
        &ldquo;{said}&rdquo;
        <br />
        <span style={styles.word}>You said: {word}.</span>
      </HighlightBox>
      <EmailText>A fix for this went live on {liveOn}.</EmailText>
      <EmailText>Would you check it and tell us either way? It takes one tap.</EmailText>
      <EmailButton href={fixedUrl}>That fixed it</EmailButton>
      <Text style={styles.still}>
        <Link href={stillUrl} style={styles.stillLink}>
          Still happening
        </Link>
      </Text>
      {creditOptIn === true ? (
        <EmailText>Thank you, we will credit you on the changelog.</EmailText>
      ) : null}
      <EmailText>Thank you for telling us. It is how this gets built.</EmailText>
      <EmailText>The Mind Light team</EmailText>
    </BaseLayout>
  );
}

const styles = {
  word: {
    display: 'inline-block',
    marginTop: '8px',
    fontSize: '13px',
    color: '#888888',
  },
  still: {
    margin: '0 0 20px',
    fontSize: '15px',
    lineHeight: '1.6',
    textAlign: 'center' as const,
  },
  stillLink: {
    color: '#555555',
    fontWeight: 600,
    textDecoration: 'underline',
  },
} as const;

FlagLiveEmail.PreviewProps = {
  line: 'The spending tab shows a blank page after I pick a fund',
  severityWord: "I'm stuck",
  flaggedOn: 'Tue, Sep 15, 2026',
  liveOn: 'Fri, Sep 18, 2026',
  fixedUrl:
    'https://mindlight.studio/dashboard?flags=11111111-1111-4111-8111-111111111111&answer=fixed',
  stillUrl:
    'https://mindlight.studio/dashboard?flags=11111111-1111-4111-8111-111111111111&answer=still',
  creditOptIn: true,
} as FlagLiveEmailProps;

export default FlagLiveEmail;
