/**
 * `costPhrase` is the read half of `costSentence`, short enough for the control that spends
 * it: counts only, with the sentence as the control's description.
 */
import { describe, expect, it } from 'vitest';
import { costPhrase, costSentence } from './costSentence';

describe('costPhrase', () => {
  it('counts the requests and the walks, and leaves naming the walk to the sentence', () => {
    const cost = {
      requests: 1,
      walks: [{ count: 1, kind: 'user-membership' as const }],
      writes: 0,
    };
    expect(costPhrase(cost)).toBe('1 request + 1 walk');
    expect(costSentence(cost)).toBe('Takes 1 request and 1 user group-list walk.');
  });

  it('adds walks of different kinds into one count', () => {
    expect(
      costPhrase({
        requests: 2,
        walks: [
          { count: 1, kind: 'user-membership' },
          { count: 2, kind: 'membership' },
        ],
        writes: 0,
      }),
    ).toBe('2 requests + 3 walks');
  });

  it('quotes a walk that fans out in the sentence’s words, never as one walk', () => {
    const cost = {
      requests: 0,
      walks: [{ count: 1, kind: 'group-name-search' as const, upTo: 5 }],
      writes: 0,
    };
    expect(costPhrase(cost)).toBe(costSentence(cost).replace(/^Takes (.*)\.$/, '$1'));
    expect(costPhrase(cost)).not.toMatch(/^1 walk/);
  });

  it('says a read of nothing in words, never as zero', () => {
    expect(costPhrase({ requests: 0, writes: 0 })).toBe('No requests');
    expect(costSentence({ requests: 0, writes: 0 })).toBe('Takes no requests.');
  });

  it('leaves the sentence’s write clause unchanged', () => {
    expect(costSentence({ requests: 2, writes: 3 })).toBe(
      'Takes 2 requests. Makes 3 changes in Okta.',
    );
  });
});
