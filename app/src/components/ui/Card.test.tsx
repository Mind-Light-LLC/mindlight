import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Card } from './Card';

describe('Card', () => {
  it('renders children in the default (non-interactive) state', () => {
    render(
      <Card>
        <Card.Header title="Title" subtitle="Subtitle" />
        <Card.Body>Body</Card.Body>
      </Card>,
    );
    expect(screen.getByText('Title')).toBeInTheDocument();
    expect(screen.getByText('Subtitle')).toBeInTheDocument();
    expect(screen.getByText('Body')).toBeInTheDocument();
  });

  it('exposes button role and fires onClick when interactive', () => {
    const onClick = vi.fn();
    render(
      <Card interactive onClick={onClick}>
        <Card.Body>Click me</Card.Body>
      </Card>,
    );
    const btn = screen.getByRole('button', { name: /click me/i });
    expect(btn).toHaveAttribute('tabindex', '0');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('activates via Enter/Space when interactive', () => {
    const onClick = vi.fn();
    render(
      <Card interactive onClick={onClick}>
        <Card.Body>press me</Card.Body>
      </Card>,
    );
    const btn = screen.getByRole('button');
    fireEvent.keyDown(btn, { key: 'Enter' });
    fireEvent.keyDown(btn, { key: ' ' });
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('renders as an <a> when href is provided', () => {
    render(
      <Card href="/detail">
        <Card.Body>Go</Card.Body>
      </Card>,
    );
    const link = screen.getByRole('link', { name: /go/i });
    expect(link).toHaveAttribute('href', '/detail');
  });

  it('renders action content in the header', () => {
    render(
      <Card>
        <Card.Header title="With action" action={<button>Menu</button>} />
      </Card>,
    );
    expect(screen.getByRole('button', { name: /menu/i })).toBeInTheDocument();
  });

  it('honors variant prop (applies glass background)', () => {
    const { container } = render(
      <Card variant="glass">
        <Card.Body>glass</Card.Body>
      </Card>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.background).toContain('linear-gradient');
  });
});
