/**
 * Pins the impact card's quote to what `captureRuleImpact` issues: one group-meta request and
 * one member walk per target group, and one rules walk when the snapshot cannot serve it.
 */
import { describe, it, expect, vi } from 'vitest';
import { ruleImpactQuote } from './ruleImpactQuote';
import { createRuleImpactOperations } from '../../hooks/useOktaApi/ruleImpact';
import type { RequestResult } from '../../../shared/scheduler/types';
import { makeFakeCore, sequentialRunOperation } from '@/test/factories/coreApi';

describe('ruleImpactQuote', () => {
  it('matches the requests and walks one capture issues', async () => {
    const groupIds = ['00gFAKE1', '00gFAKE2', '00gFAKE3'];
    const makeApiRequest = vi.fn(async (): Promise<RequestResult> => ({
      success: true,
      data: [],
      headers: {},
    }));
    const getAllGroupMembers = vi.fn().mockResolvedValue([]);
    const core = makeFakeCore({ runOperation: sequentialRunOperation(), makeApiRequest });
    const { captureRuleImpact } = createRuleImpactOperations(core, getAllGroupMembers);

    await captureRuleImpact({ id: '0prFAKE1', name: 'Rule One', groupIds });

    const endpoints = makeApiRequest.mock.calls.map((call) => String((call as unknown[])[0]));
    const metaReads = endpoints.filter((e) => !e.startsWith('/api/v1/groups/rules'));
    const rulesWalks = endpoints.filter((e) => e.startsWith('/api/v1/groups/rules'));
    const quote = ruleImpactQuote(groupIds.length);

    expect(metaReads).toHaveLength(quote.requests);
    expect(quote.walks).toEqual([
      { count: getAllGroupMembers.mock.calls.length, kind: 'membership' },
      { count: rulesWalks.length, kind: 'group-rule' },
    ]);
    expect(quote.writes).toBe(0);
  });
});
