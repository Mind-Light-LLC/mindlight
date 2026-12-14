import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MindLightWordmark } from './MindLightWordmark';

describe('MindLightWordmark', () => {
  it('renders the stacked MIND / LIGHT vector wordmark with currentColor fill and accessible label', () => {
    render(<MindLightWordmark height={24} style={{ color: 'rgb(235, 201, 105)' }} />);

    const wrapper = screen.getByTestId('mind-light-wordmark');
    expect(wrapper).toHaveTextContent('Mind Light');
    expect(wrapper).toHaveStyle({ color: 'rgb(235, 201, 105)' });

    const svg = wrapper.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('viewBox', '184 216 676 491');
    expect(svg).toHaveAttribute('height', '24');

    const group = wrapper.querySelector('g');
    expect(group).toHaveAttribute('fill', 'currentColor');
  });

  it('omits the screen-reader span when label is empty', () => {
    render(<MindLightWordmark height="2rem" label="" />);

    const wrapper = screen.getByTestId('mind-light-wordmark');
    expect(wrapper).toHaveTextContent('');
    expect(wrapper.querySelector('svg')).toHaveStyle({ height: '2rem', width: 'auto' });
  });
});
