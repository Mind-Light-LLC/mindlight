/**
 * Shared React Email layout + primitives for every Mind Light email.
 *
 * Single source of truth for brand chrome (logo, footer, color, spacing) so
 * every template is consistent. Authored with BARE specifiers (`react`,
 * `@react-email/components`) so the SAME files render in two runtimes:
 *   - Deno Edge senders, via each function's `deno.json` imports map.
 *   - The Node `email dev` preview CLI, via root node_modules.
 * See ./README.md for the dual-runtime rule.
 */
import * as React from 'react';
import {
  Html,
  Head,
  Preview,
  Body,
  Container,
  Section,
  Img,
  Text,
  Link,
  Button,
  Heading,
} from '@react-email/components';

/** Brand tokens. Gold is the Mind Light accent; dark is the primary action color. */
export const brand = {
  gold: '#D4AF37',
  ink: '#1a1a1a',
  body: '#444444',
  muted: '#888888',
  pageBg: '#f3f3f3',
  cardBg: '#ffffff',
  cardBorder: '#e5e5e5',
  highlightBg: '#f9f9f9',
  highlightBorder: '#eaeaea',
  // Canonical www host: email image proxies that do not follow the apex 307
  // redirect (mindlight.studio -> www) would otherwise fail to load the mark.
  logoUrl: 'https://www.mindlight.studio/images/mind-light-mark-black.png',
} as const;

/**
 * Compliance footer for mail sent ON BEHALF OF a nonprofit.
 *
 * CAN-SPAM and CASL both require a commercial message to identify the sender,
 * carry the sender's physical postal address, and offer a working opt-out. None
 * of the three existed in this layout before, which made every commercial send
 * from the platform non-compliant regardless of the recipient's country.
 *
 * `unsubscribeUrl` is present ONLY for commercial mail. A transactional message
 * (a receipt, a password reset, a team invitation) must NOT carry an unsubscribe
 * link, because it is owed to the recipient and cannot be opted out of.
 */
export interface EmailComplianceProps {
  /** Commercial mail only. Omit for transactional. */
  unsubscribeUrl?: string | null;
  /** The sending organization as the recipient knows it. */
  senderName?: string | null;
  /** The organization's physical postal address. Required for commercial mail. */
  senderAddress?: string | null;
  /** One line on why this message reached them. Strengthens the consent record. */
  consentReason?: string | null;
}

export interface BaseLayoutProps {
  /** Inbox preview snippet (the gray text shown after the subject). */
  previewText: string;
  /**
   * Optional. Read defensively throughout: the `email export` CLI renders every
   * template with `{}` regardless of PreviewProps, so an unguarded access here
   * breaks the whole export. See ./README.md.
   */
  compliance?: EmailComplianceProps;
  children?: React.ReactNode;
}

/** Sender identification plus opt-out. Renders nothing when nothing is supplied. */
function ComplianceFooter({ compliance }: { compliance?: EmailComplianceProps }) {
  const senderName = compliance?.senderName ?? null;
  const senderAddress = compliance?.senderAddress ?? null;
  const unsubscribeUrl = compliance?.unsubscribeUrl ?? null;
  const consentReason = compliance?.consentReason ?? null;

  if (!senderName && !senderAddress && !unsubscribeUrl) return null;

  return (
    <Section style={styles.compliance}>
      {consentReason ? <Text style={styles.footerText}>{consentReason}</Text> : null}
      {senderName ? (
        <Text style={styles.footerText}>
          Sent by {senderName}
          {senderAddress ? `, ${senderAddress}` : ''}.
        </Text>
      ) : senderAddress ? (
        <Text style={styles.footerText}>{senderAddress}</Text>
      ) : null}
      {unsubscribeUrl ? (
        <Text style={styles.footerText}>
          <Link href={unsubscribeUrl} style={styles.footerLink}>
            Unsubscribe from these emails
          </Link>
        </Text>
      ) : null}
    </Section>
  );
}

export function BaseLayout({ previewText, compliance, children }: BaseLayoutProps) {
  return (
    <Html lang="en">
      <Head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,500;9..144,600&display=swap"
        />
      </Head>
      <Preview>{previewText}</Preview>
      <Body style={styles.body}>
        <Container style={styles.wrapper}>
          <Section style={styles.logoContainer}>
            <Img src={brand.logoUrl} alt="Mind Light" height={48} style={styles.logo} />
          </Section>
          <Section style={styles.card}>{children}</Section>
          <Section style={styles.footer}>
            <Text style={styles.footerText}>
              Questions? Visit our{' '}
              <Link href="https://mindlight.studio/support" style={styles.footerLink}>
                support site
              </Link>
              .
            </Text>
            <Text style={styles.footerText}>
              Please do not reply to this email. It is unmonitored.
            </Text>
            <ComplianceFooter compliance={compliance} />
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

/** Card title. */
export function EmailHeading({ children }: { children?: React.ReactNode }) {
  return <Heading style={styles.heading}>{children}</Heading>;
}

/** Body paragraph. */
export function EmailText({ children }: { children?: React.ReactNode }) {
  return <Text style={styles.text}>{children}</Text>;
}

/** Primary call to action (dark button, white label). */
export function EmailButton({ href, children }: { href: string; children?: React.ReactNode }) {
  return (
    <Section style={styles.buttonWrap}>
      <Button href={href} style={styles.button}>
        {children}
      </Button>
    </Section>
  );
}

/** Inset box used for reasons / notices (e.g. claim rejection reason). */
export function HighlightBox({
  children,
  tone = 'neutral',
}: {
  children?: React.ReactNode;
  tone?: 'neutral' | 'warning';
}) {
  return (
    <Section style={tone === 'warning' ? styles.highlightWarn : styles.highlight}>
      <Text style={styles.highlightText}>{children}</Text>
    </Section>
  );
}

/** Centered one-time / verification code display. */
export function EmailCode({ children }: { children?: React.ReactNode }) {
  return (
    <Section style={styles.codeBox}>
      <Text style={styles.codeText}>{children}</Text>
    </Section>
  );
}

const bodyFont =
  '"Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif';
const headingFont = '"Fraunces", Georgia, "Times New Roman", serif';

const styles: Record<string, React.CSSProperties> = {
  body: { margin: 0, padding: '40px 0', backgroundColor: brand.pageBg, fontFamily: bodyFont },
  wrapper: { maxWidth: '520px', margin: '0 auto', padding: '0 20px' },
  logoContainer: { textAlign: 'center', marginBottom: '32px' },
  logo: { height: '48px', width: 'auto', display: 'inline-block' },
  card: {
    backgroundColor: brand.cardBg,
    borderRadius: '8px',
    padding: '32px',
    border: `1px solid ${brand.cardBorder}`,
    marginBottom: '24px',
  },
  heading: {
    margin: '0 0 20px',
    fontFamily: headingFont,
    fontSize: '22px',
    fontWeight: 600,
    color: brand.ink,
    letterSpacing: '-0.4px',
  },
  text: { margin: '0 0 16px', fontSize: '15px', lineHeight: '1.6', color: brand.body },
  buttonWrap: { textAlign: 'center', margin: '8px 0 4px' },
  button: {
    display: 'inline-block',
    backgroundColor: brand.gold,
    color: brand.ink,
    fontSize: '14px',
    fontWeight: 600,
    textDecoration: 'none',
    padding: '12px 28px',
    borderRadius: '6px',
    margin: '8px 0',
  },
  highlight: {
    backgroundColor: brand.highlightBg,
    border: `1px solid ${brand.highlightBorder}`,
    borderRadius: '6px',
    padding: '16px',
    margin: '20px 0',
  },
  highlightWarn: {
    backgroundColor: '#FEF3C7',
    border: '1px solid #FDE68A',
    borderRadius: '6px',
    padding: '16px',
    margin: '20px 0',
  },
  highlightText: {
    margin: 0,
    fontSize: '15px',
    lineHeight: '1.6',
    color: brand.ink,
    whiteSpace: 'pre-wrap',
  },
  codeBox: {
    backgroundColor: brand.highlightBg,
    border: `1px solid ${brand.highlightBorder}`,
    borderRadius: '6px',
    padding: '20px',
    margin: '20px 0',
    textAlign: 'center',
  },
  codeText: {
    margin: 0,
    fontFamily: bodyFont,
    fontSize: '30px',
    fontWeight: 700,
    letterSpacing: '6px',
    color: brand.ink,
    textAlign: 'center',
  },
  footer: { textAlign: 'center' },
  footerText: { fontSize: '13px', lineHeight: '1.5', color: brand.muted, margin: '0 0 4px' },
  footerLink: { color: '#555555', textDecoration: 'underline' },
  compliance: {
    marginTop: '16px',
    paddingTop: '12px',
    borderTop: `1px solid ${brand.highlightBorder}`,
    textAlign: 'center',
  },
};
