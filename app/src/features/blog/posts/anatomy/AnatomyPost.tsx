/**
 * "Anatomy of an honest answer: how Phil works". Sections 3 to 5 plus the
 * authorship colophon; sections 1 and 2 live in anatomySections.tsx. This is
 * the article BODY only; the page chrome (hero, byline, meta) is owned by
 * BlogPostPage so every post renders inside the same shell.
 */
import React from 'react';
import { BLOG, SANS, articlePStyle } from '../../blogStyles';
import { BatteryFigure, LearningLoopFigure } from './AnatomyFigures';
import { AnatomySectionOne, AnatomySectionTwo, Figure, SectionHeading } from './anatomySections';

function AnatomySectionThree() {
  return (
    <>
      <SectionHeading number="3.">Phil writes his own exams</SectionHeading>
      <p style={articlePStyle}>
        A promise like the one above is only as good as the machinery that checks it survives every
        code change. Phil&apos;s behavior is pinned by a layered battery that runs, in full, before
        any change merges. There is no flag to skip it.
      </p>

      <Figure
        label="Figure 3. The verification battery, by the numbers"
        caption={
          <>
            <b style={{ color: BLOG.ink }}>Five layers, every merge.</b> Unit tests exercise the
            engine&apos;s parts; golden checks drive the <em>real</em> core through scripted
            scenarios; frozen cases pin exact behaviors with a fail-closed 100% bar; a nightly
            model-graded pass reviews answer quality on top.
          </>
        }
      >
        <BatteryFigure />
      </Figure>

      <p style={articlePStyle}>
        The layer we&apos;re most proud of is the one Phil generates himself. A build tool drives
        the <em>actual production engine</em>, the same code that answers you, through a battery of
        scripted scenarios and freezes each resulting trajectory into a case file: what was asked,
        which skill routed, what was cited, whether the evidence gate enforced, which of the four
        outcomes emerged. Those frozen files become the exam every future change must pass, graded
        against a locked 100% bar. When we intentionally change Phil&apos;s behavior, we regenerate
        and review the diff; the exam updates only when a human agrees the new behavior is the right
        one.
      </p>
      <p style={articlePStyle}>
        The abstention behavior above is a live example: the engine generated its own regression
        cases proving that a bare workspace abstains on factual questions, still answers general
        ones, and that a workspace whose only content is one indexed document gets a real, cited
        answer rather than a refusal. Those three cases now gate every merge, forever. Phil, in a
        real sense, wrote the test that keeps himself honest.
      </p>
    </>
  );
}

function AnatomySectionFour() {
  return (
    <>
      <SectionHeading number="4.">How Phil learns without gambling your data</SectionHeading>
      <p style={articlePStyle}>
        Phil improves from use, but through a loop with humans standing at both gates.
      </p>

      <Figure
        label="Figure 4. The learning loop"
        caption={
          <>
            <b style={{ color: BLOG.ink }}>The strongest signal is an edit.</b> When you rewrite one
            of Phil&apos;s drafts and then actually use your version, that pair (his draft, your
            improvement) is worth more than a thousand thumbs. Every pair is scrubbed of personal
            data before it becomes training signal, and nothing changes Phil&apos;s behavior without
            passing the full exam suite.
          </>
        }
      >
        <LearningLoopFigure />
      </Figure>

      <p style={articlePStyle}>
        The same conservatism governs action. Phil can <em>draft</em> writes (a grant submission, an
        outcome record, a letter), but the model loop is structurally unable to execute them. Drafts
        are staged; a person approves; and the code paths that actually write are separate endpoints
        the model cannot reach, annotated in the source, quite literally, &quot;this is not a skill:
        the model loop can never reach it.&quot; Phil cannot book your money, send your letters, or
        edit your records on his own initiative. That&apos;s not a policy. It&apos;s the shape of
        the code.
      </p>
    </>
  );
}

function AnatomySectionFive() {
  return (
    <>
      <SectionHeading number="5.">Why build it this way</SectionHeading>
      <p style={articlePStyle}>
        Nonprofits run on trust: with donors, with funders, with boards. An assistant that&apos;s
        right 95% of the time and confidently wrong 5% of the time is not a tool a development
        director can put in front of a funder. So we spent our engineering budget on the unglamorous
        parts: a verifier that strikes unproven sentences, an evidence gate that blocks unverifiable
        answers, four honest outcomes instead of one confident voice, an exam suite the engine
        writes for itself, and a learning loop with humans at both gates.
      </p>
      <p style={articlePStyle}>
        The trade is explicit: Phil will sometimes tell you he doesn&apos;t know. Early on, before
        your documents are indexed and before your programs and donations are in, he&apos;ll say it
        more than a slicker assistant would. But every answer he does give traces to something real
        in your workspace, and the more you add, the more specific he gets. We think that&apos;s the
        only version of this technology worth putting in front of the people doing the work.
      </p>
    </>
  );
}

function AnatomyColophon() {
  return (
    <aside
      aria-label="How this post was written"
      style={{
        border: `1px solid ${BLOG.hair}`,
        borderRadius: 12,
        background: BLOG.card,
        padding: '18px 20px',
        marginTop: '3em',
        boxShadow: BLOG.shadow,
      }}
    >
      <h3
        style={{
          fontFamily: SANS,
          fontSize: '0.72rem',
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: BLOG.goldDeep,
          fontWeight: 800,
          margin: '0 0 0.6em',
        }}
      >
        Written by AI, verified by humans
      </h3>
      <p
        style={{
          fontFamily: SANS,
          fontSize: '0.88rem',
          lineHeight: 1.65,
          color: BLOG.muted,
          margin: '0 0 0.7em',
        }}
      >
        This essay was drafted by Claude, the AI engineering assistant that works inside the Mind
        Light codebase, and then edited and fact-checked by the humans who built Phil. Every
        mechanism and every count above was verified against the source code and the day&apos;s test
        results before publishing.
      </p>
      <p
        style={{
          fontFamily: SANS,
          fontSize: '0.88rem',
          lineHeight: 1.65,
          color: BLOG.muted,
          margin: 0,
        }}
      >
        That division of labor is the same contract Phil runs on: the machine drafts, the humans
        verify, and nothing ships on confidence alone. We label our writing the same way we label
        Phil&apos;s answers, so you always know which is which. Posts drafted by a person carry
        &quot;Written by human&quot; instead.
      </p>
    </aside>
  );
}

function AnatomyPost() {
  return (
    <>
      <AnatomySectionOne />
      <AnatomySectionTwo />
      <AnatomySectionThree />
      <AnatomySectionFour />
      <AnatomySectionFive />
      <AnatomyColophon />
    </>
  );
}

export default AnatomyPost;
