import { MlGlassPanel } from '@components/ui/MlGlassPanel/MlGlassPanel';
import { colors } from '@styles/tokens';

import type { ProgramSurfaceModuleProps } from '../../registry/moduleRegistry';

type QuickLink = { label: string; tabId: string };

function parseQuickLinks(config: Record<string, unknown>): QuickLink[] {
  const raw = config.links;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
      const o = entry as Record<string, unknown>;
      const label = typeof o.label === 'string' ? o.label.trim() : '';
      const tabId = typeof o.tabId === 'string' ? o.tabId.trim() : '';
      if (!label || !tabId) return null;
      return { label, tabId };
    })
    .filter((link): link is QuickLink => link !== null);
}

export function QuickLinksModule({ module }: ProgramSurfaceModuleProps) {
  const links = parseQuickLinks(module.config);

  return (
    <MlGlassPanel data-testid="program-module-quick_links">
      <div style={{ padding: '1rem' }}>
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>{module.title}</h3>
        {links.length > 0 ? (
          <ul
            style={{
              margin: '0.65rem 0 0',
              paddingLeft: 0,
              listStyle: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.35rem',
            }}
          >
            {links.map((link) => (
              <li
                key={`${link.tabId}-${link.label}`}
                style={{
                  fontSize: '0.85rem',
                  fontWeight: 650,
                  color: colors.successDark,
                }}
              >
                {link.label}
                <span style={{ color: colors.textTertiary, fontWeight: 500 }}> · {link.tabId}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem', color: colors.textTertiary }}>
            Quick links will list related workspace tabs here.
          </p>
        )}
      </div>
    </MlGlassPanel>
  );
}
