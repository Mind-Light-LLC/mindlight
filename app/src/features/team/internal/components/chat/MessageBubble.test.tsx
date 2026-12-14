// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const useSignedAssetUrlMock = vi.fn<(url: string | null | undefined) => string | null>();

vi.mock('@hooks/useSignedAssetUrl', () => ({
  useSignedAssetUrl: (url: string | null | undefined) => useSignedAssetUrlMock(url),
}));

vi.mock('@components/ui/ConfirmDialog', () => ({
  useConfirmDialog: () => vi.fn().mockResolvedValue(false),
}));

vi.mock('@/features/phil', () => ({
  renderText: (text: string) => text,
}));

import MessageBubble from './MessageBubble';

describe('MessageBubble attachment URL safety', () => {
  beforeEach(() => {
    useSignedAssetUrlMock.mockReset();
    useSignedAssetUrlMock.mockImplementation((url) => url ?? null);
  });

  afterEach(() => {
    cleanup();
  });

  it('renders https file and image attachments with rel="noopener noreferrer"', () => {
    const { rerender } = render(
      <MessageBubble
        msg={{
          id: 'm1',
          user_id: 'u1',
          content: 'Attached PDF',
          file_metadata: {
            name: 'budget.pdf',
            url: 'https://cdn.example/budget.pdf',
            type: 'application/pdf',
          },
        }}
        userProfiles={{ u1: { full_name: 'Ada Lovelace' } }}
        animateEntry={false}
      />,
    );

    const docLink = screen.getByRole('link', { name: 'budget.pdf' });
    expect(docLink).toHaveAttribute('href', 'https://cdn.example/budget.pdf');
    expect(docLink).toHaveAttribute('rel', 'noopener noreferrer');

    rerender(
      <MessageBubble
        msg={{
          id: 'm2',
          user_id: 'u1',
          content: 'Attached image',
          file_metadata: {
            name: 'receipt.png',
            url: 'https://cdn.example/receipt.png',
            type: 'image/png',
          },
        }}
        userProfiles={{ u1: { full_name: 'Ada Lovelace' } }}
        animateEntry={false}
      />,
    );

    const img = screen.getByRole('img', { name: 'receipt.png' });
    expect(img).toHaveAttribute('src', 'https://cdn.example/receipt.png');
    expect(img.closest('a')).toHaveAttribute('href', 'https://cdn.example/receipt.png');
    expect(img.closest('a')).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it.each([
    'javascript:alert(document.cookie)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    '//evil.example/payload',
  ])('blocks dangerous attachment href %s for both document and image branches', (unsafeUrl) => {
    const { unmount } = render(
      <MessageBubble
        msg={{
          id: 'm-doc',
          user_id: 'u1',
          content: 'Check attachment',
          file_metadata: {
            name: 'malicious.pdf',
            url: unsafeUrl,
            type: 'application/pdf',
          },
        }}
        userProfiles={{ u1: { full_name: 'Ada Lovelace' } }}
        animateEntry={false}
      />,
    );
    expect(document.querySelector('a')).toBeNull();
    unmount();

    render(
      <MessageBubble
        msg={{
          id: 'm-img',
          user_id: 'u1',
          content: 'Check image',
          file_metadata: {
            name: 'malicious.png',
            url: unsafeUrl,
            type: 'image/png',
          },
        }}
        userProfiles={{ u1: { full_name: 'Ada Lovelace' } }}
        animateEntry={false}
      />,
    );
    expect(document.querySelector('a')).toBeNull();
    expect(screen.queryByRole('img', { name: 'malicious.png' })).toBeNull();
    cleanup();
  });
});
