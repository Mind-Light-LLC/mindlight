/**
 * PhilSurfaceBlock — a composed workspace surface, inside the Phil window.
 *
 * This is where the surface protocol meets the assistant. Phil emits a
 * `surface` block carrying a descriptor; this component validates it against
 * the component catalog and renders it with our own components.
 *
 * THE VALIDATION HAPPENS HERE, not at the Edge, and that is deliberate. The
 * Edge caps the surface's SIZE so a runaway generator cannot emit something
 * enormous, but the thing a descriptor must satisfy is the client's catalog,
 * and the client is what renders. `parseSurfaceDescriptor` rejects a component
 * we never built and DROPS any prop the catalog does not declare, which is what
 * stops an injected handler reaching React. Guarding at the boundary that
 * actually draws is the composition rule applied to a render path.
 *
 * A descriptor that fails validation renders an honest line rather than a blank
 * space. Phil having composed something we cannot draw is information, and
 * silently showing nothing is the failure mode this whole protocol exists to
 * avoid.
 */
import { useMemo } from 'react';
import type { PhilSurfaceBlock as PhilSurfaceBlockData } from '@/types/philEnvelope';
import { parseSurfaceDescriptor } from '@/lib/surfaceProtocol';
import { SurfaceRenderer } from '@features/surfaces';
import {
  domainAccentStyleVars,
  resolveBlockDomainAccent,
  type DomainAccentSource,
  type ResolvedBlockDomainAccent,
} from './philBlockAccent';
import { PhilBlockCitations } from './PhilBlockCitations';
import type { PhilBlockComponentProps } from './blockRegistry';

const INK = 'var(--ml-color-text-primary, #111827)';
const INK_MUTED = 'var(--ml-color-text-muted, #64748b)';

export interface PhilSurfaceBlockProps extends PhilBlockComponentProps {
  block: PhilSurfaceBlockData;
}

export function PhilSurfaceBlock({
  block,
  onCitationActivate,
  'data-testid': testId = 'phil-surface-block',
}: PhilSurfaceBlockProps) {
  const parsed = useMemo(() => parseSurfaceDescriptor(block.surface), [block.surface]);
  const resolvedAccent = useMemo<ResolvedBlockDomainAccent | undefined>(() => {
    const direct = resolveBlockDomainAccent(block as DomainAccentSource);
    if (direct) return direct;
    if (parsed.ok && parsed.descriptor) {
      for (const node of parsed.descriptor.nodes) {
        const props = node.props as DomainAccentSource | undefined;
        if (!props) continue;
        const fromNode = resolveBlockDomainAccent(props);
        if (fromNode) return fromNode;
      }
    }
    return undefined;
  }, [block, parsed]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        ...domainAccentStyleVars(resolvedAccent),
      }}
      data-accent={resolvedAccent?.domain}
      data-testid={testId}
    >
      {typeof block.title === 'string' && block.title.trim() ? (
        <h4
          style={{
            margin: 0,
            fontSize: '0.78rem',
            fontWeight: 800,
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            color: resolvedAccent ? resolvedAccent.hex : INK_MUTED,
          }}
        >
          {block.title}
        </h4>
      ) : null}

      {parsed.ok && parsed.descriptor ? (
        <SurfaceRenderer descriptor={parsed.descriptor} />
      ) : (
        <p
          style={{ margin: 0, fontSize: '0.82rem', color: INK }}
          data-testid="phil-surface-invalid"
        >
          Phil put together a view this workspace cannot show yet.
        </p>
      )}

      {Array.isArray(block.citations) && block.citations.length > 0 ? (
        <PhilBlockCitations citations={block.citations} onCitationActivate={onCitationActivate} />
      ) : null}
    </div>
  );
}
