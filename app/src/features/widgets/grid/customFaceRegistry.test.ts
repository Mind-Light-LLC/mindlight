import { describe, expect, it } from 'vitest';
import { getDynamicCardFace, registerDynamicCardFace } from './customFaceRegistry';
import type { CardStencil } from './stencils/stencilTypes';

describe('customFaceRegistry', () => {
  it('registers and retrieves declarative dynamic card face payloads by stencil identity', () => {
    const stencil: CardStencil = {
      kind: 'figure',
      useModel: () => ({ value: { display: '10' }, line: 'Rows' }),
    };
    const other: CardStencil = {
      kind: 'figure',
      useModel: () => ({ value: { display: '0' }, line: 'Empty' }),
    };
    const payload = {
      kind: 'developing' as const,
      props: {
        stage: 'drafting' as const,
        promptPreview: 'Show monthly gifts',
        onCancel: () => undefined,
      },
    };

    expect(getDynamicCardFace(stencil)).toBeUndefined();
    const returned = registerDynamicCardFace(stencil, payload);
    expect(returned).toBe(stencil);
    expect(getDynamicCardFace(stencil)).toBe(payload);
    expect(getDynamicCardFace(other)).toBeUndefined();
  });
});
