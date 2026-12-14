import { describe, expect, it } from 'vitest';
import { stableStreamingPrefix } from './philMarkdownStreaming';

describe('stableStreamingPrefix (UI10: no raw markdown flashes while streaming)', () => {
  it('passes finished text through unchanged', () => {
    expect(stableStreamingPrefix('Two **programs** run.\n\n- one\n- two')).toBe(
      'Two **programs** run.\n\n- one\n- two',
    );
  });

  it('holds back an unclosed bold run instead of printing the asterisks', () => {
    expect(stableStreamingPrefix('The lead program is **Urban Can')).toBe('The lead program is');
  });

  it('holds back a table until its rows stop arriving', () => {
    const text = 'Three matches.\n\n| Funder | Amount |\n| --- | --- |\n| Rose Hi';
    expect(stableStreamingPrefix(text)).toBe('Three matches.');
  });

  it('holds back an unclosed code fence', () => {
    expect(stableStreamingPrefix('Run:\n\n```bash\nnpm run bu')).toBe('Run:');
  });

  it('holds back a link still in flight but keeps a plain bracket note', () => {
    expect(stableStreamingPrefix('Open [your pipeline](/dashboard/gra')).toBe('Open');
    expect(stableStreamingPrefix('Funded [per the 990] last year')).toBe(
      'Funded [per the 990] last year',
    );
  });
});
