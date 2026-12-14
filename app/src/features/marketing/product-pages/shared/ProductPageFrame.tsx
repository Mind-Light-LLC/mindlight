import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import PageMeta from '@components/ui/PageMeta';
import { pageSurface } from '@styles/pageSurface';

import s from './productPage.module.css';

export interface ProductPageProps {
  /** Browser title and the meta description, via PageMeta. */
  title: string;
  description: string;
  path: string;
  /** The rail hue this workspace owns, from src/styles/palette.ts. */
  accent: string;
  closing: { heading: string; body: string };
  children: ReactNode;
}

/** The paper ground every product area page stands on, with the closing call. */
export const ProductPage = ({
  title,
  description,
  path,
  accent,
  closing,
  children,
}: ProductPageProps) => (
  <main
    className={s.page}
    style={{ '--pp-accent': accent, '--pp-paper': pageSurface(path) } as CSSProperties}
  >
    <PageMeta title={title} description={description} path={path} type="product" />
    {children}
    <section className={s.closing} aria-label="Get started">
      <h2 className={s.h2}>{closing.heading}</h2>
      <p className={s.closingBody}>{closing.body}</p>
      <div className={s.row} style={{ justifyContent: 'center', gap: '14px 22px' }}>
        <Link to="/request-demo" className={s.primary}>
          Request a demo
        </Link>
        <Link to="/pricing" className={s.secondary}>
          View pricing
        </Link>
      </div>
    </section>
  </main>
);

export interface SectionHeadProps {
  id: string;
  eyebrow: string;
  title: string;
  /** Right-hand text or controls; wraps under the title on narrow screens. */
  aside?: ReactNode;
}

/** Eyebrow, serif heading, and an optional aside, above a page section. */
export const SectionHead = ({ id, eyebrow, title, aside }: SectionHeadProps) => (
  <div className={s.head}>
    <div className={s.stack}>
      <div className={s.eyebrow}>{eyebrow}</div>
      <h2 id={id} className={s.h2}>
        {title}
      </h2>
    </div>
    {aside}
  </div>
);

export interface WorkspaceTitleProps {
  name: string;
  subtitle: string;
}

/** The workspace header as the product draws it: serif name beside a 3px spine. */
export const WorkspaceTitle = ({ name, subtitle }: WorkspaceTitleProps) => (
  <div className={s.wsTitle}>
    <span className={s.wsSpine} aria-hidden="true" />
    <div>
      <p className={s.wsName}>{name}</p>
      <p className={s.wsSub}>{subtitle}</p>
    </div>
  </div>
);

/** Phil's one-line presence: what he is doing. */
export const PhilLine = ({ children }: { children: ReactNode }) => (
  <div className={s.philLine}>{children}</div>
);
