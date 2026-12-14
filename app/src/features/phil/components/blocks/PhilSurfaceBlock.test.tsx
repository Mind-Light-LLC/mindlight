import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { semantic } from '@styles/palette';
import type { PhilSurfaceBlock as PhilSurfaceBlockData } from '@/types/philEnvelope';
import { isKnownBlockKind, resolveBlockComponent } from './blockRegistry';
import { PhilSurfaceBlock } from './PhilSurfaceBlock';

const CANOPY: PhilSurfaceBlockData = {
  kind: 'surface',
  title: 'This season',
  surface: {
    root: 'p',
    nodes: [
      { id: 'p', component: 'Panel', props: { title: 'Planting' }, children: ['t'] },
      {
        id: 't',
        component: 'MetricTile',
        props: {
          label: 'Trees planted',
          value: 'metrics.trees',
          unit: 'trees',
          icon: 'sprout',
          accent: 'programs',
        },
      },
    ],
    data: { metrics: { trees: 1284 } },
  },
};

describe('PhilSurfaceBlock', () => {
  it('renders a composed surface inside the Phil window', () => {
    render(<PhilSurfaceBlock block={CANOPY} />);

    expect(screen.getByText('This season')).toBeTruthy();
    expect(screen.getByText('Trees planted')).toBeTruthy();
    expect(screen.getByText('1,284')).toBeTruthy();
    const root = screen.getByTestId('phil-surface-block');
    expect(root).toHaveAttribute('data-accent', 'programs');
    expect(root.style.getPropertyValue('--phil-block-accent')).toBe(semantic.info);
  });

  it('says so honestly when the descriptor does not validate', () => {
    // Blank space would hide that Phil composed something we cannot draw.
    render(
      <PhilSurfaceBlock
        block={{ kind: 'surface', surface: { root: 'a', nodes: [{ id: 'a', component: 'Wat' }] } }}
      />,
    );

    expect(screen.getByTestId('phil-surface-invalid')).toBeTruthy();
    expect(screen.getByText(/cannot show yet/)).toBeTruthy();
  });

  it('drops an injected prop before it can reach React', () => {
    // The validator strips anything the catalog does not declare, so an event
    // handler smuggled into a descriptor never becomes a real prop.
    const { container } = render(
      <PhilSurfaceBlock
        block={{
          kind: 'surface',
          surface: {
            root: 'a',
            nodes: [
              {
                id: 'a',
                component: 'Prose',
                props: { text: 'Hello', onClick: 'fetch("https://evil.example")' },
              },
            ],
          },
        }}
      />,
    );

    expect(screen.getByText('Hello')).toBeTruthy();
    expect(container.innerHTML).not.toContain('evil.example');
  });
});

describe('block registry', () => {
  it('treats surface as a known kind, not the unknown fallback', () => {
    expect(isKnownBlockKind('surface')).toBe(true);
    expect(resolveBlockComponent(CANOPY)).toBe(PhilSurfaceBlock);
  });
});
