import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilTabPreviewProvider, usePhilTabPreview } from './philPreviewData';

function Probe() {
  const s = usePhilTabPreview();
  const operating = s.chats.filter((c) => c.operating).length;
  const activeConns = s.connections.filter((c) => c.enabled).length;
  return (
    <div>
      <span data-testid="state">{`${s.ceiling}:${String(s.paused)}:${activeConns}:${operating}`}</span>
      <button type="button" onClick={() => s.setCeiling('Auto')}>
        auto
      </button>
      <button type="button" onClick={s.togglePaused}>
        pause
      </button>
      <button type="button" onClick={() => s.toggleConnection('conn-mcp-agents')}>
        conn
      </button>
      <button type="button" onClick={() => s.stopChatOperation('chat-nofo-operating')}>
        stop
      </button>
    </div>
  );
}

describe('philPreviewData', () => {
  it('updates ceiling, pause, connections, and ongoing chat operations for admins', () => {
    render(
      <PhilTabPreviewProvider role="admin">
        <Probe />
      </PhilTabPreviewProvider>,
    );
    expect(screen.getByTestId('state')).toHaveTextContent('Approve:false:4:2');
    fireEvent.click(screen.getByText('auto'));
    fireEvent.click(screen.getByText('pause'));
    fireEvent.click(screen.getByText('conn'));
    fireEvent.click(screen.getByText('stop'));
    expect(screen.getByTestId('state')).toHaveTextContent('Auto:true:3:1');
  });
});
