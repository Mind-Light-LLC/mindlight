import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhilPillBar, type PhilPillBarProps } from './PhilPillBar';
import { attachmentMeta, pillBarChip, pillBarPlaceholder } from './pillBarCopy';
import { useActiveWorkspacePlaceholder } from './useActiveWorkspacePlaceholder';

const getWorkspaceBlueprintPlaceholderMock = vi.hoisted(() =>
  vi.fn<(query: { id?: string | null; name?: string | null } | null | undefined) => string | null>(
    () => null,
  ),
);
vi.mock('@features/widgets', () => ({
  getWorkspaceBlueprintPlaceholder: (
    query: { id?: string | null; name?: string | null } | null | undefined,
  ) => getWorkspaceBlueprintPlaceholderMock(query),
}));

/**
 * The conversation pill bar, by the bar states board (2026-11-16): a plus to add
 * a file, the field, the mic where the plan allows it, and send. The orb and the
 * word Phil are gone; one chip says Phil is working, something waits on you, or
 * there is a thread to resume, and opens the sheet. Enter sends, Shift+Enter
 * breaks the line, and a picked file shows as a card until it is sent.
 */

function renderBar(overrides: Partial<PhilPillBarProps> = {}) {
  const props: PhilPillBarProps = {
    hidden: false,
    chip: null,
    reaction: null,
    placeholder: 'Ask Phil anything',
    voice: { available: true, isArmed: false, toggle: vi.fn() },
    onOpen: vi.fn(),
    onSend: vi.fn(),
    onOrbReact: vi.fn(),
    ...overrides,
  };
  return { ...render(<PhilPillBar {...props} />), props };
}

const receipt = () =>
  new File(['x'.repeat(184 * 1024)], 'Ortiz_gift_receipt.pdf', { type: 'application/pdf' });

describe('PhilPillBar', () => {
  it('is a labelled field with add a file, mic and send, and no orb or name', () => {
    renderBar();
    expect(screen.getByRole('textbox', { name: 'Message Phil' })).toHaveAttribute(
      'placeholder',
      'Ask Phil anything',
    );
    expect(screen.getByRole('button', { name: 'Add a file' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Talk to Phil' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    expect(screen.queryByTestId('phil-island-orb')).not.toBeInTheDocument();
    expect(screen.queryByTestId('phil-island-capsule')).not.toBeInTheDocument();
    expect(screen.getByTestId('phil-island-bar')).not.toHaveTextContent('Phil');
  });

  it('arms send once there is text, and Enter sends it trimmed with no file', async () => {
    const user = userEvent.setup();
    const { props } = renderBar();
    const field = screen.getByRole('textbox', { name: 'Message Phil' });
    const send = screen.getByRole('button', { name: 'Send' });
    await user.type(field, '   ');
    expect(send).toBeDisabled();
    await user.type(field, 'Which fund pays for the food order? ');
    expect(send).toBeEnabled();
    expect(send).toHaveAttribute('data-ready', 'true');
    await user.keyboard('{Enter}');
    expect(props.onSend).toHaveBeenCalledWith('Which fund pays for the food order?', null);
    expect(field).toHaveValue('');
    expect(send).toBeDisabled();
  });

  it('breaks the line on Shift+Enter instead of sending', async () => {
    const user = userEvent.setup();
    const { props } = renderBar();
    const field = screen.getByRole('textbox', { name: 'Message Phil' });
    await user.type(field, 'First line');
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    await user.type(field, 'Second line');
    expect(props.onSend).not.toHaveBeenCalled();
    expect(field).toHaveValue('First line\nSecond line');
  });

  it('shows a picked file as a card, sends it with the text, then clears it', async () => {
    const user = userEvent.setup();
    const { props } = renderBar();
    const file = receipt();
    await user.upload(screen.getByTestId('phil-island-file-input'), file);
    const card = screen.getByTestId('phil-island-attachment');
    expect(card).toHaveTextContent('Ortiz_gift_receipt.pdf');
    expect(card).toHaveTextContent('PDF, 184 KB');
    expect(screen.getByTestId('phil-island-bar')).toHaveAttribute('data-has-file', 'true');
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
    await user.type(screen.getByRole('textbox', { name: 'Message Phil' }), 'Log this gift');
    await user.keyboard('{Enter}');
    expect(props.onSend).toHaveBeenCalledWith('Log this gift', file);
    expect(screen.queryByTestId('phil-island-attachment')).not.toBeInTheDocument();
  });

  it('sends a file on its own, and removes one without sending', async () => {
    const user = userEvent.setup();
    const { props } = renderBar();
    const file = receipt();
    await user.upload(screen.getByTestId('phil-island-file-input'), file);
    await user.click(screen.getByRole('button', { name: 'Remove Ortiz_gift_receipt.pdf' }));
    expect(screen.queryByTestId('phil-island-attachment')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await user.upload(screen.getByTestId('phil-island-file-input'), file);
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(props.onSend).toHaveBeenCalledWith('', file);
  });

  it('accepts CSV, Word, and Excel documents and turns away unsupported or blocked files with the reason', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { props } = renderBar();

    const sheet = new File(['a,b'], 'donors.csv', { type: 'text/csv' });
    await user.upload(screen.getByTestId('phil-island-file-input'), sheet);
    expect(screen.getByTestId('phil-island-attachment')).toHaveTextContent('donors.csv');
    await user.click(screen.getByRole('button', { name: 'Remove donors.csv' }));

    const docx = new File(['docx'], 'APCC_Bylaws.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    await user.upload(screen.getByTestId('phil-island-file-input'), docx);
    expect(screen.getByTestId('phil-island-attachment')).toHaveTextContent('APCC_Bylaws.docx');
    await user.click(screen.getByRole('button', { name: 'Remove APCC_Bylaws.docx' }));

    const archive = new File(['PK'], 'bundle.zip', { type: 'application/zip' });
    await user.upload(screen.getByTestId('phil-island-file-input'), archive);
    expect(screen.queryByTestId('phil-island-attachment')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Phil can read PDF, Word (.docx), Excel (.xlsx), CSV, text, Markdown, JPEG, PNG, GIF, and WebP files.',
    );

    window.dispatchEvent(
      new CustomEvent('mindlight:phil-stage-document', {
        detail: { workspaceFileId: 'wf-42', title: 'APCC_Bylaws.docx' },
      }),
    );
    expect(props.onSend).toHaveBeenCalledWith(
      'Stage workspace updates from "APCC_Bylaws.docx" (workspaceFileId: wf-42).',
      null,
    );
  });

  it('marks focus on the bar while the field has it', async () => {
    const user = userEvent.setup();
    renderBar();
    const bar = screen.getByTestId('phil-island-bar');
    expect(bar).toHaveAttribute('data-focused', 'false');
    await user.click(screen.getByRole('textbox', { name: 'Message Phil' }));
    expect(bar).toHaveAttribute('data-focused', 'true');
    await user.click(document.body);
    expect(bar).toHaveAttribute('data-focused', 'false');
  });

  it('draws the chip with its line and orb state, and opens the sheet from it', async () => {
    const user = userEvent.setup();
    const { props } = renderBar({
      chip: { kind: 'working', orbState: 'thinking', label: 'Working on it' },
    });
    const chip = screen.getByTestId('phil-island-capsule');
    expect(screen.getByTestId('phil-island-status')).toHaveTextContent('Working on it');
    expect(screen.getByTestId('phil-island-orb')).toHaveAttribute('data-orb', 'thinking');
    expect(chip).toHaveAttribute('aria-haspopup', 'dialog');
    await user.click(chip);
    expect(props.onOpen).toHaveBeenCalledTimes(1);
    expect(props.onSend).not.toHaveBeenCalled();
  });

  it('offers no mic where the plan or the browser does not allow voice', () => {
    renderBar({ voice: { available: false, isArmed: false, toggle: vi.fn() } });
    expect(screen.queryByRole('button', { name: 'Talk to Phil' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
  });

  it('toggles voice from the mic; while listening the field gives way to the level line and a stop', async () => {
    const user = userEvent.setup();
    const toggle = vi.fn();
    const { unmount } = renderBar({ voice: { available: true, isArmed: false, toggle } });
    await user.click(screen.getByRole('button', { name: 'Talk to Phil' }));
    expect(toggle).toHaveBeenCalledTimes(1);
    unmount();
    renderBar({ voice: { available: true, isArmed: true, toggle } });
    expect(screen.getByTestId('phil-island-bar')).toHaveAttribute('data-listening', 'true');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByTestId('phil-island-listening')).toHaveTextContent(
      'Listening. Say what you need.',
    );
    await user.click(screen.getByRole('button', { name: 'Stop listening' }));
    expect(toggle).toHaveBeenCalledTimes(2);
  });

  it('marks the chip expanded while the sheet is open and places the idle capsule in the trailing control group before Voice and Send', () => {
    renderBar({ hidden: true, chip: { kind: 'idle', orbState: 'idle', label: '' } });
    const capsule = screen.getByTestId('phil-island-capsule');
    const field = screen.getByTestId('phil-island-field');
    const voiceBtn = screen.getByTestId('phil-island-voice');
    const sendBtn = screen.getByTestId('phil-island-send');

    expect(capsule).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByTestId('phil-island-orb')).toBeNull();
    expect(field.compareDocumentPosition(capsule) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      capsule.compareDocumentPosition(voiceBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      capsule.compareDocumentPosition(sendBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('switches inline into PhilPillBarLiveVoiceRow during a live call and returns to composer on end', async () => {
    const user = userEvent.setup();
    const onStopLive = vi.fn();
    const onOpen = vi.fn();
    const { rerender } = renderBar({
      onOpen,
      liveVoice: {
        isLive: true,
        isConnecting: false,
        callStage: 'listening',
        isMuted: false,
        liveError: null,
        userTranscript: 'Show restricted grants',
        assistantTranscript: 'Two restricted grants are active.',
        persona: 'phil',
        onSelectPersona: vi.fn(),
        onToggleMute: vi.fn(),
        onStopLive,
      },
    });

    expect(await screen.findByTestId('phil-pill-bar-live-voice')).toBeInTheDocument();
    expect(screen.getByTestId('phil-island-bar')).toHaveAttribute('data-listening', 'true');
    expect(screen.queryByRole('textbox', { name: 'Message Phil' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open your conversation with Phil' }));
    expect(onOpen).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'End voice call' }));
    expect(onStopLive).toHaveBeenCalledTimes(1);

    rerender(
      <PhilPillBar
        hidden={false}
        chip={null}
        reaction={null}
        placeholder="Ask Phil anything"
        voice={{ available: true, isArmed: false, toggle: vi.fn() }}
        liveVoice={null}
        onOpen={onOpen}
        onSend={vi.fn()}
        onOrbReact={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('phil-pill-bar-live-voice')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message Phil' })).toBeInTheDocument();
  });
});

describe('pillBarChip', () => {
  const base = { statusLine: '', attentionCount: 0, hasThread: false } as const;

  it('says what Phil is doing while he works', () => {
    expect(pillBarChip({ ...base, orbState: 'thinking', statusLine: 'Working on it' })).toEqual({
      kind: 'working',
      orbState: 'thinking',
      label: 'Working on it',
    });
  });

  it('counts what waits on you, in plain words', () => {
    expect(pillBarChip({ ...base, orbState: 'attention', attentionCount: 1 })?.label).toBe(
      '1 needs your OK',
    );
    expect(pillBarChip({ ...base, orbState: 'attention', attentionCount: 3 })?.label).toBe(
      '3 need your OK',
    );
  });

  it('offers an unlabeled idle orb opener at rest when there is a thread, with no Resume label', () => {
    expect(pillBarChip({ ...base, orbState: 'idle', hasThread: true })).toEqual({
      kind: 'idle',
      orbState: 'idle',
      label: '',
    });
    expect(pillBarChip({ ...base, orbState: 'idle' })).toBeNull();
  });
});

describe('pillBarPlaceholder', () => {
  it('asks an example question for the tab', () => {
    expect(pillBarPlaceholder('home')).toBe('Ask Phil anything');
    expect(pillBarPlaceholder('donors')).toBe('Ask about a donor, a gift, or a thank-you');
    expect(pillBarPlaceholder('financials')).toBe('Ask about cash, a fund, or a bill');
    expect(pillBarPlaceholder('memory')).toBe('Ask about anything in here');
  });

  it('falls back to the open question for a tab without its own', () => {
    expect(pillBarPlaceholder('nope')).toBe('Ask Phil anything');
  });

  it('uses a trimmed non-empty workspace placeholder override up to 80 characters', () => {
    expect(pillBarPlaceholder('programs', '  Ask about placements, landlords, or funding  ')).toBe(
      'Ask about placements, landlords, or funding',
    );
    const exact80 = 'A'.repeat(80);
    expect(pillBarPlaceholder('programs', exact80)).toBe(exact80);
  });

  it('falls back to the tab placeholder when the override is blank, missing, or over 80 characters', () => {
    const programsDefault = 'Ask about a program, its people, or its results';
    expect(pillBarPlaceholder('programs', '')).toBe(programsDefault);
    expect(pillBarPlaceholder('programs', '   \t\n  ')).toBe(programsDefault);
    expect(pillBarPlaceholder('programs', null)).toBe(programsDefault);
    expect(pillBarPlaceholder('programs', undefined)).toBe(programsDefault);
    expect(pillBarPlaceholder('programs', 'A'.repeat(81))).toBe(programsDefault);
  });

  it('never uses an em dash', () => {
    for (const tab of ['home', 'donors', 'grants', 'programs', 'events', 'team', 'trail'])
      expect(pillBarPlaceholder(tab)).not.toMatch(/\u2014/);
  });
});

describe('useActiveWorkspacePlaceholder', () => {
  afterEach(() => {
    window.localStorage.removeItem('ml_active_custom_workspace_meta_v1');
    getWorkspaceBlueprintPlaceholderMock.mockReset();
    getWorkspaceBlueprintPlaceholderMock.mockReturnValue(null);
  });

  it('returns null outside the programs root tab even when custom workspace meta exists', () => {
    window.localStorage.setItem(
      'ml_active_custom_workspace_meta_v1',
      JSON.stringify({ id: 'housing-placements', label: 'Housing Placements' }),
    );
    getWorkspaceBlueprintPlaceholderMock.mockReturnValue(
      'Ask about placements, landlords, or funding',
    );
    const { result } = renderHook(() => useActiveWorkspacePlaceholder('grants'));
    expect(result.current).toBeNull();
  });

  it('reads the blueprint placeholder on programs and updates on meta change events', async () => {
    window.localStorage.setItem(
      'ml_active_custom_workspace_meta_v1',
      JSON.stringify({ id: 'housing-placements', label: 'Housing Placements', pageId: 'pg-1' }),
    );
    getWorkspaceBlueprintPlaceholderMock.mockImplementation((query) =>
      query?.id === 'housing-placements'
        ? 'Ask about placements, landlords, or funding'
        : query?.id === 'spring-gala'
          ? 'Ask about guests, sponsors, or the auction'
          : null,
    );

    const { result } = renderHook(() => useActiveWorkspacePlaceholder('programs'));
    await waitFor(() => {
      expect(result.current).toBe('Ask about placements, landlords, or funding');
    });

    act(() => {
      window.dispatchEvent(
        new CustomEvent('ml-custom-workspace-meta-changed', {
          detail: { id: 'spring-gala', label: 'Spring Gala' },
        }),
      );
    });
    expect(result.current).toBe('Ask about guests, sponsors, or the auction');

    act(() => {
      window.dispatchEvent(new CustomEvent('ml-custom-workspace-meta-changed', { detail: null }));
    });
    expect(result.current).toBeNull();
  });
});

describe('attachmentMeta', () => {
  it('reads the type and a rounded size', () => {
    expect(attachmentMeta({ type: 'image/png', size: 512 })).toBe('PNG, 1 KB');
    expect(attachmentMeta({ type: 'application/pdf', size: 3.4 * 1024 * 1024 })).toBe(
      'PDF, 3.4 MB',
    );
    expect(attachmentMeta({ type: '', size: 2048 })).toBe('File, 2 KB');
  });
});
