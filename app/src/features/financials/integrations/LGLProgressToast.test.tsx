import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { zIndex } from '@styles/tokens';
import LGLProgressToast from './LGLProgressToast';

describe('LGLProgressToast', () => {
  it('uses the toast layer and stays inside a narrow window', () => {
    render(<LGLProgressToast progress={40} progressMsg="Syncing Little Green Light" />);
    const toast = screen.getByTestId('lgl-progress-toast');
    expect(Number(toast.style.zIndex)).toBe(zIndex.toast);
    expect(toast.style.width).toBe('calc(100vw - 2rem)');
    expect(toast.style.maxWidth).toBe('320px');
    expect(toast.style.zIndex).not.toBe('999999');
  });
});
