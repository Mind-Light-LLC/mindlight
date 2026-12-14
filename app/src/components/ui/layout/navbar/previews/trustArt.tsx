/**
 * Preview wireframes for the Trust dropdown. Labels repeat only what the
 * pages themselves state (checked 2026-10-08): the three pillars on Why Trust
 * Us, the privacy standards with export and a deletion request, and on
 * Security encryption at rest, access by role, one organization's records
 * kept apart from another's, and no independent audit yet. Keep them in step
 * with src/components/marketing/security/securityClaims.ts.
 */
import { Bot, Building2, KeyRound, Lock, Workflow } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Bar, Card, Grow, IconTile, Lbl, Mini, Pill, Rise, Row, Spacer, WireHead } from './wireKit';
import { Check, Ring } from './wireMarks';
import type { ArtProps } from './artTypes';

const PILLARS: Array<[LucideIcon, number]> = [
  [Building2, 78],
  [Workflow, 64],
  [Bot, 84],
];

export const WhyTrustArt = ({ label, icon }: ArtProps) => (
  <>
    <WireHead icon={icon} label={label} chip="Three pillars" />
    {PILLARS.map(([Icon, w], k) => (
      <Rise key={w} i={1 + k}>
        <Card>
          <Row>
            <IconTile icon={Icon} size={22} />
            <Grow>
              <Bar w={w} kind="title" i={1 + k} />
              <Bar w={w - 24} i={2 + k} />
            </Grow>
          </Row>
        </Card>
      </Rise>
    ))}
    <Rise i={4}>
      <Card>
        <Lbl>Receipts</Lbl>
        {[70, 56].map((w, k) => (
          <Row key={w}>
            <Check accent />
            <Grow>
              <Bar w={w} i={5 + k} />
            </Grow>
          </Row>
        ))}
      </Card>
    </Rise>
  </>
);

const STANDARDS = ['No ads', 'No training on your records', 'Nothing sent without your yes'];

export const PrivacyArt = ({ label, icon }: ArtProps) => (
  <>
    <WireHead icon={icon} label={label} chip="Your data" />
    <Rise i={1}>
      <Card gap={8}>
        <Lbl>Our standards</Lbl>
        {STANDARDS.map((s) => (
          <Row key={s}>
            <Check accent />
            <Mini>{s}</Mini>
          </Row>
        ))}
      </Card>
    </Rise>
    <Rise i={3}>
      <Card>
        <Lbl>What we do with your data</Lbl>
        <Bar w={92} i={4} />
        <Bar w={78} i={5} />
        <Bar w={54} i={6} />
      </Card>
    </Rise>
    <Rise i={5}>
      <Row end>
        <Pill>Export</Pill>
        <Pill go>Request deletion</Pill>
      </Row>
    </Rise>
  </>
);

const LAYERS: Array<[LucideIcon, string]> = [
  [Lock, 'Encrypted at rest'],
  [KeyRound, 'Access by role'],
  [Building2, 'Each organization apart'],
];

export const SecurityArt = ({ label, icon }: ArtProps) => (
  <>
    <WireHead icon={icon} label={label} chip="How it is protected" />
    {LAYERS.map(([Icon, text], k) => (
      <Rise key={text} i={1 + k} style={{ marginLeft: k * 8 }}>
        <Card>
          <Row gap={8}>
            <IconTile icon={Icon} size={22} />
            <Mini>{text}</Mini>
            <Spacer />
            <Check />
          </Row>
        </Card>
      </Rise>
    ))}
    <Rise i={4}>
      <Card>
        <Lbl>Not yet</Lbl>
        <Row gap={8}>
          <Ring />
          <Mini>Independent audit</Mini>
        </Row>
      </Card>
    </Rise>
  </>
);
