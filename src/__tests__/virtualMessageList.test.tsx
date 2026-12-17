/* AX-56 / NFR-053: long threads render only a bounded window of rows. */
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { VIRTUALIZE_ABOVE, VirtualMessageList } from '../components/chat/VirtualMessageList';

describe('VirtualMessageList', () => {
  it('renders a bounded number of rows for 1000 messages', () => {
    const html = renderToString(
      <VirtualMessageList
        count={1000}
        getKey={(i) => `m${i}`}
        renderRow={(i) => <p className="row">Message {i}</p>}
        getScrollElement={() => null}
        stickToBottom={() => true}
        lastKey="m999"
        estimateSize={80}
        initialRect={{ width: 600, height: 800 }}
      />,
    );
    const rows = html.match(/class="row"/g)?.length ?? 0;
    expect(rows).toBeGreaterThan(0);
    expect(rows).toBeLessThanOrEqual(40);
    // Opens at the newest message.
    expect(html).toContain('data-index="999"');
    expect(html).not.toContain('data-index="0"');
  });

  it('switches on above 200 messages', () => {
    expect(VIRTUALIZE_ABOVE).toBe(200);
  });
});
