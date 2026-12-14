/**
 * Preview wireframes for the Resources dropdown. Each sketches what its page
 * holds today (checked 2026-10-08): the Guide's section sidebar, the blog's
 * first post, the changelog's release table, the contact form, the founder
 * letter and history on About, and the brand kit's logo, colors and type.
 */
import { WIRE_SOFT, useTone } from './tone';
import { Bar, Card, Grow, Lbl, Pill, Rise, Row, WireHead } from './wireKit';
import type { ArtProps } from './artTypes';

const Hero = ({ height = 64 }: { height?: number }) => {
  const { glow } = useTone();
  return (
    <div
      style={{
        height,
        borderRadius: 8,
        border: `1px solid ${WIRE_SOFT}`,
        background: `linear-gradient(135deg, ${glow}, rgba(255,255,255,0.03) 70%)`,
      }}
    />
  );
};

export const GuideArt = ({ label, icon }: ArtProps) => {
  const { accent, glow } = useTone();
  return (
    <>
      <WireHead icon={icon} label={label} chip="Section by section" />
      <Rise
        i={1}
        style={{ display: 'grid', gridTemplateColumns: '70px minmax(0, 1fr)', gap: 8, flex: 1 }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, paddingTop: 2 }}>
          {[80, 64, 72, 56, 68].map((w, k) => (
            <div
              key={w}
              style={{
                padding: '4px 5px',
                borderRadius: 5,
                background: k === 0 ? glow : 'transparent',
                borderLeft: `2px solid ${k === 0 ? accent : 'transparent'}`,
              }}
            >
              <Bar w={w} kind={k === 0 ? 'accent' : 'line'} i={1 + k} />
            </div>
          ))}
        </div>
        <Card>
          <Lbl tight>What is Mind Light?</Lbl>
          <Bar w={96} kind="title" i={2} />
          <Bar w={92} i={3} />
          <Bar w={86} i={4} />
          <Bar w={64} i={5} />
          <Hero height={46} />
          <Bar w={90} i={6} />
          <Bar w={52} i={7} />
        </Card>
      </Rise>
    </>
  );
};

export const BlogArt = ({ label, icon }: ArtProps) => (
  <>
    <WireHead icon={icon} label={label} chip="Notes from the build" />
    <Rise i={1}>
      <Card>
        <Hero />
        <Bar w={88} kind="title" i={2} />
        <Bar w={70} kind="title" i={3} />
        <Bar w={94} i={4} />
        <Bar w={60} i={5} />
        <Row end>
          <Pill>Read</Pill>
        </Row>
      </Card>
    </Rise>
  </>
);

export const ChangelogArt = ({ label, icon }: ArtProps) => {
  const { accent, glow } = useTone();
  return (
    <>
      <WireHead icon={icon} label={label} chip="Newest first" />
      <Rise i={1}>
        <Card gap={0}>
          {[86, 72, 64, 78, 58].map((w, k) => (
            <div
              key={w}
              style={{
                display: 'grid',
                gridTemplateColumns: '34px minmax(0, 1fr)',
                gap: 8,
                alignItems: 'center',
                padding: '7px 2px',
                borderTop: k === 0 ? undefined : `1px solid ${WIRE_SOFT}`,
              }}
            >
              <span
                style={{
                  height: 14,
                  borderRadius: 4,
                  background: k === 0 ? glow : 'rgba(255,255,255,0.06)',
                  border: `1px solid ${k === 0 ? accent : WIRE_SOFT}`,
                }}
              />
              <Grow>
                <Bar w={w} kind="title" i={1 + k} />
                <Bar w={w - 28} i={2 + k} />
              </Grow>
            </div>
          ))}
        </Card>
      </Rise>
      <Rise i={4}>
        <Row end>
          <Pill>Latest is marked</Pill>
        </Row>
      </Rise>
    </>
  );
};

const Field = ({ label, tall }: { label: string; tall?: boolean }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    <Lbl tight>{label}</Lbl>
    <div
      style={{
        height: tall ? 48 : 22,
        borderRadius: 7,
        border: `1px solid ${WIRE_SOFT}`,
        background: 'rgba(255,255,255,0.04)',
      }}
    />
  </div>
);

export const SupportArt = ({ label, icon }: ArtProps) => (
  <>
    <WireHead icon={icon} label={label} chip="Contact form" />
    <Rise i={1}>
      <Card gap={8}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <Field label="Name" />
          <Field label="Organization" />
        </div>
        <Field label="Email" />
        <Field label="Message" tall />
        <Row end>
          <Pill go>Send</Pill>
        </Row>
      </Card>
    </Rise>
  </>
);

export const AboutArt = ({ label, icon }: ArtProps) => {
  const { accent } = useTone();
  return (
    <>
      <WireHead icon={icon} label={label} chip="Our story" />
      <Rise i={1}>
        <Card>
          <Lbl>A letter from the founder</Lbl>
          <Bar w={96} kind="title" i={2} />
          <Bar w={90} i={3} />
          <Bar w={84} i={4} />
          <Bar w={92} i={5} />
          <Bar w={38} kind="accent" i={6} />
        </Card>
      </Rise>
      <Rise i={4}>
        <Card>
          <Lbl>A history of giving</Lbl>
          <div
            style={{
              position: 'relative',
              height: 22,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: '50%',
                height: 1,
                background: WIRE_SOFT,
              }}
            />
            {[0.35, 0.45, 0.55, 0.7, 1].map((o) => (
              <span
                key={o}
                style={{
                  position: 'relative',
                  width: 9,
                  height: 9,
                  borderRadius: '50%',
                  background: accent,
                  opacity: o,
                }}
              />
            ))}
          </div>
        </Card>
      </Rise>
    </>
  );
};

const SWATCHES = ['#D4AF37', '#0b0a08', '#ffffff', '#2a2520', '#8fb8ff'];

export const BrandKitArt = ({ label, icon }: ArtProps) => (
  <>
    <WireHead icon={icon} label={label} chip="For press" />
    <Rise i={1}>
      <div
        style={{
          padding: '14px 0',
          textAlign: 'center',
          borderRadius: 8,
          border: `1px solid ${WIRE_SOFT}`,
          background: 'rgba(0,0,0,0.35)',
          color: '#D4AF37',
          fontSize: '0.95rem',
          fontWeight: 700,
          letterSpacing: '0.02em',
        }}
      >
        Mind Light
      </div>
    </Rise>
    <Rise i={2}>
      <Card>
        <Lbl>Colors</Lbl>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 5 }}>
          {SWATCHES.map((c) => (
            <span
              key={c}
              style={{
                aspectRatio: '1',
                borderRadius: 6,
                background: c,
                border: `1px solid ${WIRE_SOFT}`,
              }}
            />
          ))}
        </div>
      </Card>
    </Rise>
    <Rise i={3}>
      <Card>
        <Lbl>Type and tone of voice</Lbl>
        <Row gap={10}>
          <span style={{ fontSize: '1.9rem', fontWeight: 700, lineHeight: 1, color: '#fff' }}>
            Aa
          </span>
          <Grow>
            <Bar w={84} kind="title" i={4} />
            <Bar w={60} i={5} />
          </Grow>
        </Row>
      </Card>
    </Rise>
  </>
);
