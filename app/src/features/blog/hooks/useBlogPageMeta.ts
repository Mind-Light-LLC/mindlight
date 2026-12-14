/**
 * Per-page SEO meta for the public blog (title, description, canonical,
 * Open Graph, Twitter card), per the public-site rules. The SPA has no
 * helmet library; this hook mutates head tags directly and restores the
 * previous title on unmount so app navigation stays clean.
 */
import { useEffect } from 'react';

const CANONICAL_ORIGIN = 'https://mindlight.studio';

interface BlogPageMetaArgs {
  title: string;
  description: string;
  /** Path beginning with /, e.g. /resources/blog/some-post. */
  path: string;
  ogType?: 'website' | 'article';
}

function upsertMeta(selector: string, create: () => HTMLMetaElement, content: string): void {
  let tag = document.head.querySelector<HTMLMetaElement>(selector);
  if (!tag) {
    tag = create();
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function upsertNamedMeta(name: string, content: string): void {
  upsertMeta(
    `meta[name="${name}"]`,
    () => {
      const tag = document.createElement('meta');
      tag.setAttribute('name', name);
      return tag;
    },
    content,
  );
}

function upsertPropertyMeta(property: string, content: string): void {
  upsertMeta(
    `meta[property="${property}"]`,
    () => {
      const tag = document.createElement('meta');
      tag.setAttribute('property', property);
      return tag;
    },
    content,
  );
}

function upsertCanonical(href: string): void {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function useBlogPageMeta({
  title,
  description,
  path,
  ogType = 'article',
}: BlogPageMetaArgs): void {
  useEffect(() => {
    const previousTitle = document.title;
    const url = `${CANONICAL_ORIGIN}${path}`;

    document.title = title;
    upsertNamedMeta('description', description);
    upsertCanonical(url);
    upsertPropertyMeta('og:title', title);
    upsertPropertyMeta('og:description', description);
    upsertPropertyMeta('og:type', ogType);
    upsertPropertyMeta('og:url', url);
    upsertNamedMeta('twitter:card', 'summary');
    upsertNamedMeta('twitter:title', title);
    upsertNamedMeta('twitter:description', description);

    return () => {
      document.title = previousTitle;
    };
  }, [title, description, path, ogType]);
}
