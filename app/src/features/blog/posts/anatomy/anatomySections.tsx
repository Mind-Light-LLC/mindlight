/**
 * Article sections 1 and 2 for "Anatomy of an honest answer" plus the shared
 * Figure wrapper. Copy is the published essay text: em-dash free, honest
 * counts, mindlight.studio only.
 */
import React from 'react';
import {
  BLOG,
  articleH2Style,
  articlePStyle,
  figCaptionStyle,
  figLabelStyle,
  sectionNumberStyle,
} from '../../blogStyles';
import { PipelineFigure } from './AnatomyFigures';
import { SentenceFatesPanel, StatusGridPanel } from './AnatomyPanels';

interface FigureProps {
  label: string;
  caption: React.ReactNode;
  children: React.ReactNode;
}

export function Figure({ label, caption, children }: FigureProps) {
  return (
    <figure style={{ margin: '2.2em 0' }}>
      <span style={figLabelStyle}>{label}</span>
      <div style={{ marginTop: 8 }}>{children}</div>
      <figcaption style={figCaptionStyle}>{caption}</figcaption>
    </figure>
  );
}

export function SectionHeading({ number, children }: { number: string; children: string }) {
  return (
    <h2 style={articleH2Style}>
      <span style={sectionNumberStyle}>{number}</span> {children}
    </h2>
  );
}

export function AnatomySectionOne() {
  return (
    <>
      <p style={articlePStyle}>
        Ask an AI assistant about your organization&apos;s finances and it will answer: fluently,
        confidently, and fast. These models are already remarkable, and they keep improving at a
        pace that is genuinely hard to overstate. That progress is exactly why the engineering
        around the model matters more, not less. A more capable model reasons better about the facts
        it is given, but it still needs a trustworthy channel to <em>your</em> ledger, and it still
        needs a system that guarantees a sentence about <em>your</em> nonprofit traces to a real
        record rather than a confident guess. Capability and correctness are different problems: the
        first belongs to the frontier labs and will keep racing ahead, and the second is ours to
        build carefully, so it never has to be taken on faith. That second guarantee is engineered
        around the model, in the system that decides what it can see, what it must cite, and what it
        is allowed to say. We built Phil around a plain contract:{' '}
        <strong>
          every factual claim about your organization must trace to a real record in your workspace,
          or it doesn&apos;t ship.
        </strong>{' '}
        The rest of this essay is what it takes, mechanically, to keep that promise.
      </p>

      <SectionHeading number="1.">One question, end to end</SectionHeading>
      <p style={articlePStyle}>
        Phil is a single engine with a deliberately thin core: the loop that runs each
        conversational turn is a few hundred lines that never touch the database, never pick a
        model, and never special-case a feature. Everything interesting is pushed into typed,
        testable parts around it.
      </p>
      <p style={articlePStyle}>
        When you send a message, it passes through identity and access checks (Phil only ever sees
        the workspace you belong to, and every turn draws from a metered allowance), then hits a{' '}
        <strong>router</strong>. The router is deterministic. No model call, no cost, no randomness.
        Specific intents route to specialist skills: drafting a grant application, reviewing one,
        editing your mission ledger, briefing you on a donor, composing a document. Everything else
        lands in the <strong>research loop</strong>, where Phil investigates your question by
        calling read-only tools, a dozen of them, covering programs, donations, grants, finances,
        events, team, and an indexed library of your documents, for up to a bounded number of rounds
        inside a hard time budget.
      </p>

      <Figure
        label="Figure 1. The turn pipeline"
        caption={
          <>
            <b style={{ color: BLOG.ink }}>Every turn takes one path through the same pipeline.</b>{' '}
            Routing costs zero tokens; the research loop is capped at a fixed number of tool calls
            and model rounds inside a hard wall-clock budget, so no question can run away with time
            or cost.
          </>
        }
      >
        <PipelineFigure />
      </Figure>

      <p style={articlePStyle}>
        One build detail worth naming: the models themselves are pluggable and tiered. Quick checks
        run on a fast, inexpensive frontier model; everyday reasoning runs on a stronger one; the
        hardest drafting work escalates to the most capable tier. The model identifiers live in
        exactly one file in the codebase, every turn&apos;s token usage and estimated cost land in
        an audit record, and no product logic anywhere depends on which vendor is behind the
        curtain.
      </p>
    </>
  );
}

export function AnatomySectionTwo() {
  return (
    <>
      <SectionHeading number="2.">Citations or silence</SectionHeading>
      <p style={articlePStyle}>
        The interesting part isn&apos;t how Phil finds information; it&apos;s what happens to his
        draft before you see it. When Phil composes an answer, every sentence that states a fact
        about your organization must carry a citation marker pointing at something he actually
        retrieved this turn: a ledger entry, a program record, a donation row, a passage from an
        indexed document. Then a verifier walks the draft sentence by sentence.
      </p>

      <Figure
        label="Figure 2. The fate of a drafted sentence"
        caption={
          <>
            <b style={{ color: BLOG.ink }}>A fabricated citation cannot survive.</b> The verifier
            resolves every marker against what was really fetched; forged or unfetched references
            are struck, and a factual answer left with no surviving evidence is blocked by a second,
            independent gate before it reaches the screen.
          </>
        }
      >
        <SentenceFatesPanel />
      </Figure>

      <p style={articlePStyle}>
        The result of all this is that every turn ends in exactly one of four typed outcomes. Not a
        vibe, a type, recorded in the audit trail and rendered honestly in the interface:
      </p>

      <StatusGridPanel />

      <p style={articlePStyle}>
        Abstention deserves a special word, because it&apos;s where most assistants quietly fail. A
        brand-new workspace, an organization that signed up ten minutes ago, contains almost
        nothing. Ask that empty workspace &quot;what&apos;s our annual budget?&quot; and Phil
        doesn&apos;t guess, doesn&apos;t generalize, doesn&apos;t produce a confident paragraph of
        filler. A deterministic check runs <em>before any model is called</em>: no mission on file,
        no ledger, no programs, and no indexed documents means a typed abstention and a pointer to
        add your data. Ask the same empty workspace &quot;what can you do?&quot; and he answers
        fully; general questions never require your data. That distinction, between what needs
        evidence and what doesn&apos;t, is enforced in code, not requested in a prompt.
      </p>

      <blockquote
        style={{
          borderLeft: `3px solid ${BLOG.gold}`,
          padding: '0.2em 0 0.2em 1.2em',
          margin: '2em 0',
          fontSize: '1.2rem',
          lineHeight: 1.5,
          color: BLOG.ink,
          fontStyle: 'italic',
          maxWidth: '56ch',
        }}
      >
        Phil&apos;s defining feature isn&apos;t what he can say. It&apos;s what he structurally
        cannot say: a made-up fact about your organization, delivered in a confident voice.
      </blockquote>
    </>
  );
}
