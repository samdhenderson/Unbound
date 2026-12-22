/**
 * A link's destination landing on the rule rung (`useRuleArrival`), mocked at
 * the `useOktaApi` facade. What these pin: each verb lands as if the reader had
 * pressed it, a verb the rung would not offer is withheld and the rule simply
 * opens, nothing lands while the tab is hidden, and a destination is spent once.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FormattedRule, OktaUser } from '../../../shared/types';
import type { RuleArrival } from './useRuleArrival';

const api = vi.hoisted(() => ({
  makeApiRequest: vi.fn(),
  loadQualificationSubject: vi.fn(),
  // The editor's picker searches through the rung's one client.
  searchGroups: vi.fn().mockResolvedValue([]),
  // The impact card's read; parked, so the card stays reading.
  captureRuleImpact: vi.fn(() => new Promise(() => {})),
  cancelOperation: vi.fn(),
}));

vi.mock('../../hooks/useOktaApi', () => ({
  useOktaApi: () => api,
}));

import RuleDetailView, { type RuleDetailViewProps } from './RuleDetailView';
import { NavigationProvider } from '../../contexts/NavigationContext';

const subjectUser: OktaUser = {
  id: '00uFAKESUBJECT',
  status: 'ACTIVE',
  profile: {
    login: 'ada@example.com',
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    department: 'Engineering',
  },
};

const rule = (over: Partial<FormattedRule> = {}): FormattedRule => ({
  id: '0prFAKE0000000001',
  name: 'Engineering auto-assign',
  status: 'ACTIVE',
  condition: 'user.department == "Engineering"',
  conditionExpression: 'user.department == "Engineering"',
  groupIds: ['00gFAKETARGET1'],
  groupNames: ['Engineering – All'],
  allGroupNamesMap: {},
  userAttributes: ['department'],
  created: '2024-01-01T00:00:00.000Z',
  lastUpdated: '2025-01-01T00:00:00.000Z',
  ...over,
});

const base: RuleDetailViewProps = {
  rule: rule(),
  oktaOrigin: null,
  sticky: false,
  targetTabId: 1,
  tierOpen: false,
  onTierOpenChange: vi.fn(),
  isConfirmingActivate: false,
  onRequestActivate: vi.fn(),
  onCancelActivate: vi.fn(),
  onConfirmActivate: vi.fn(),
  onRequestDeactivate: vi.fn(),
  // Both required for the card to offer Edit groups at all.
  onTargetsSaved: vi.fn(),
  onResumeRule: vi.fn(),
};

const view = (props: Partial<RuleDetailViewProps>) => (
  <NavigationProvider handlers={{ group: vi.fn() }}>
    <RuleDetailView {...base} {...props} />
  </NavigationProvider>
);

beforeEach(() => {
  api.makeApiRequest.mockReset();
  api.loadQualificationSubject.mockReset();
  api.captureRuleImpact.mockClear();
  api.makeApiRequest.mockResolvedValue({ success: true, data: [], headers: {} });
  api.loadQualificationSubject.mockResolvedValue({ ok: true, user: subjectUser, groups: [] });
});

describe('RuleDetailView — arriving on a verb', () => {
  it('check-user runs Check user for the named user and shows the verdict', async () => {
    const onArrivalSpent = vi.fn();
    render(view({ arrival: { verb: 'check-user', userId: subjectUser.id }, onArrivalSpent }));

    expect(await screen.findByText('Rule matches this user')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Check user' })).toBeInTheDocument();
    expect(api.loadQualificationSubject).toHaveBeenCalledTimes(1);
    expect(api.loadQualificationSubject).toHaveBeenCalledWith(subjectUser.id);
    expect(onArrivalSpent).toHaveBeenCalledTimes(1);
  });

  it('check-user is withheld with no tab to read from, and the rule simply opens', () => {
    const onArrivalSpent = vi.fn();
    render(
      view({
        targetTabId: null,
        arrival: { verb: 'check-user', userId: subjectUser.id },
        onArrivalSpent,
      }),
    );

    expect(api.loadQualificationSubject).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: 'Check user' })).not.toBeInTheDocument();
    expect(onArrivalSpent).toHaveBeenCalledTimes(1);
  });

  it('edit-condition opens the builder', () => {
    const onArrivalSpent = vi.fn();
    const onDraftCondition = vi.fn();
    render(view({ arrival: { verb: 'edit-condition' }, onDraftCondition, onArrivalSpent }));

    expect(onDraftCondition).toHaveBeenCalledTimes(1);
    expect(onArrivalSpent).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a Broken rule', { rule: rule({ status: 'INVALID' }) }],
    ['no tab', { targetTabId: null }],
  ])('edit-condition is withheld on %s, and the rule simply opens', (_name, props) => {
    const onArrivalSpent = vi.fn();
    const onDraftCondition = vi.fn();
    render(
      view({ ...props, arrival: { verb: 'edit-condition' }, onDraftCondition, onArrivalSpent }),
    );

    expect(onDraftCondition).not.toHaveBeenCalled();
    expect(onArrivalSpent).toHaveBeenCalledTimes(1);
  });

  it('edit-targets opens Edit groups, and writes nothing', () => {
    const onArrivalSpent = vi.fn();
    render(view({ arrival: { verb: 'edit-targets' }, onArrivalSpent }));

    expect(screen.getByRole('button', { name: 'Done editing' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit groups' })).not.toBeInTheDocument();
    expect(base.onTargetsSaved).not.toHaveBeenCalled();
    expect(onArrivalSpent).toHaveBeenCalledTimes(1);
  });

  it('edit-targets is withheld on a Broken rule, where the card offers no edit', () => {
    const onArrivalSpent = vi.fn();
    render(
      view({
        rule: rule({ status: 'INVALID' }),
        arrival: { verb: 'edit-targets' },
        onArrivalSpent,
      }),
    );

    expect(screen.queryByRole('button', { name: 'Done editing' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit groups' })).not.toBeInTheDocument();
    expect(onArrivalSpent).toHaveBeenCalledTimes(1);
  });

  it('edit-targets is withheld where the card cannot offer the edit (no tab)', () => {
    const onArrivalSpent = vi.fn();
    render(view({ targetTabId: null, arrival: { verb: 'edit-targets' }, onArrivalSpent }));

    expect(screen.queryByRole('button', { name: 'Done editing' })).not.toBeInTheDocument();
    expect(onArrivalSpent).toHaveBeenCalledTimes(1);
  });

  // Retargeted from the host's `onPreviewImpact` (the impact modal's trigger): the read now
  // belongs to the page's card, so "started" is the card's capture being issued.
  it("preview-impact starts the targets card's read, brings it into view and focuses it", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const onArrivalSpent = vi.fn();
    render(view({ arrival: { verb: 'preview-impact' }, onArrivalSpent }));

    expect(api.captureRuleImpact).toHaveBeenCalledTimes(1);
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(onArrivalSpent).toHaveBeenCalledTimes(1);
    await act(() => new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve())));
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }));
    expect(cancel).toHaveFocus();
  });

  it('preview-impact is withheld on a Broken rule, whose impact is not read', () => {
    const onArrivalSpent = vi.fn();
    render(
      view({
        rule: rule({ status: 'INVALID' }),
        arrival: { verb: 'preview-impact' },
        onArrivalSpent,
      }),
    );

    expect(api.captureRuleImpact).not.toHaveBeenCalled();
    expect(onArrivalSpent).toHaveBeenCalledTimes(1);
  });

  it('preview-impact is withheld on a rule with no target groups', () => {
    // The page has no impact card for such a rule.
    const onArrivalSpent = vi.fn();
    render(
      view({
        rule: rule({ groupIds: [], groupNames: [] }),
        arrival: { verb: 'preview-impact' },
        onArrivalSpent,
      }),
    );

    expect(api.captureRuleImpact).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /^Preview impact/ })).not.toBeInTheDocument();
    expect(onArrivalSpent).toHaveBeenCalledTimes(1);
  });

  it('preview-impact is withheld with no tab to read from', () => {
    const onArrivalSpent = vi.fn();
    render(view({ targetTabId: null, arrival: { verb: 'preview-impact' }, onArrivalSpent }));

    expect(api.captureRuleImpact).not.toHaveBeenCalled();
    expect(onArrivalSpent).toHaveBeenCalledTimes(1);
  });

  it('waits while the tab is hidden, and lands once it is on screen', () => {
    const onArrivalSpent = vi.fn();
    const arrival: RuleArrival = { verb: 'preview-impact' };
    const { rerender } = render(view({ isActive: false, arrival, onArrivalSpent }));

    expect(api.captureRuleImpact).not.toHaveBeenCalled();
    expect(onArrivalSpent).not.toHaveBeenCalled();

    rerender(view({ isActive: true, arrival, onArrivalSpent }));

    expect(api.captureRuleImpact).toHaveBeenCalledTimes(1);
    expect(onArrivalSpent).toHaveBeenCalledTimes(1);
  });

  it('lands a destination once, and a new one again', () => {
    const arrival: RuleArrival = { verb: 'preview-impact' };
    // A host that has not cleared it yet hands the same destination back.
    const { rerender } = render(view({ arrival }));
    rerender(view({ arrival, onArrivalSpent: () => {} }));
    expect(api.captureRuleImpact).toHaveBeenCalledTimes(1);

    // Following the link again hands a new one.
    act(() => {
      rerender(view({ arrival: { verb: 'preview-impact' } }));
    });
    expect(api.captureRuleImpact).toHaveBeenCalledTimes(2);
  });
});

const summary = (groupIds: string[]) => ({
  ruleId: '0prFAKE0000000001',
  ruleName: 'Engineering auto-assign',
  targetGroups: groupIds.map((groupId) => ({
    groupId,
    groupName: groupId,
    memberCount: 10,
    heldSolelyCount: 2,
    heldSolelyByRule: [],
  })),
  distinctMemberCount: 10,
  totalHeldSolely: 2,
  emptyRuleInventory: false,
});

describe('RuleDetailView — the impact read', () => {
  it('skips a deleted target, so its failing read cannot abort the others', async () => {
    render(
      view({
        rule: rule({
          groupIds: ['00gFAKETARGET1', '00gFAKEGONE2'],
          groupNames: ['Engineering – All', '00gFAKEGONE2'],
          missingGroupIds: ['00gFAKEGONE2'],
        }),
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Preview impact' }));

    expect(api.captureRuleImpact).toHaveBeenCalledWith(
      expect.objectContaining({ groupIds: ['00gFAKETARGET1'] }),
      expect.anything(),
    );
    expect(screen.getByRole('button', { name: 'Deleted' })).toBeInTheDocument();
  });

  it('drops a read once the rule’s target groups change, so a stale count cannot stand', async () => {
    api.captureRuleImpact.mockImplementationOnce(() =>
      Promise.resolve(summary(['00gFAKETARGET1'])),
    );
    const { rerender } = render(view({}));
    await userEvent.click(screen.getByRole('button', { name: 'Preview impact' }));
    expect(await screen.findByRole('button', { name: 'Refresh' })).toBeInTheDocument();

    // Edit groups saved: the reloaded rule carries a second target.
    rerender(
      view({
        rule: rule({
          groupIds: ['00gFAKETARGET1', '00gFAKETARGET2'],
          groupNames: ['Engineering – All', 'Slack – Eng Channel'],
        }),
      }),
    );
    expect(screen.getByRole('button', { name: 'Preview impact' })).toBeInTheDocument();
    expect(screen.getByText('Not read')).toBeInTheDocument();
  });

  it('cancels only its own read, never the shared operation', async () => {
    render(view({}));
    await userEvent.click(screen.getByRole('button', { name: 'Preview impact' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(api.cancelOperation).not.toHaveBeenCalled();
    const stop = api.captureRuleImpact.mock.calls[0] as unknown as [
      unknown,
      { isStopped: () => boolean },
    ];
    expect(stop[1].isStopped()).toBe(true);
    expect(screen.getByRole('button', { name: 'Preview impact' })).toBeInTheDocument();
  });
});

/** The deactivation confirm, traced through the page's own read (`RuleLifecycleConfirms`). */
describe('RuleDetailView — the deactivation gate', () => {
  const confirm = (props: Partial<RuleDetailViewProps> = {}) =>
    render(view({ isConfirmingDeactivate: true, onConfirmDeactivate: vi.fn(), ...props }));
  const dialog = () => within(screen.getByRole('dialog'));

  it('waits for an unread impact', () => {
    confirm();
    expect(dialog().getByRole('button', { name: 'Deactivate rule' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(dialog().getByText('Not read')).toBeInTheDocument();
  });

  it('never blocks on a failed read, and states it with its reason', async () => {
    api.captureRuleImpact.mockImplementationOnce(() =>
      Promise.reject(Object.assign(new Error('denied'), { status: 403 })),
    );
    const onConfirmDeactivate = vi.fn();
    confirm({ onConfirmDeactivate });
    await userEvent.click(dialog().getByRole('button', { name: 'Preview impact' }));
    expect(await dialog().findByRole('button', { name: 'Retry' })).toBeInTheDocument();
    const deactivate = dialog().getByRole('button', { name: 'Deactivate rule' });
    expect(deactivate).not.toHaveAttribute('aria-disabled');
    await userEvent.click(deactivate);
    expect(onConfirmDeactivate).toHaveBeenCalledTimes(1);
  });

  it('with no tab, says the read and the write cannot run', () => {
    confirm({ targetTabId: null });
    expect(dialog().getByRole('button', { name: 'Not read' })).toHaveAccessibleDescription(
      'No Okta admin tab is open in this window.',
    );
    expect(dialog().getByRole('button', { name: 'Deactivate rule' })).toHaveAccessibleDescription(
      'No Okta admin tab is open in this window.',
    );
  });

  it('with no targets, has nothing to read and offers the write', async () => {
    const onConfirmDeactivate = vi.fn();
    confirm({ rule: rule({ groupIds: [], groupNames: [] }), onConfirmDeactivate });
    expect(dialog().queryByText('Held only by this rule')).not.toBeInTheDocument();
    await userEvent.click(dialog().getByRole('button', { name: 'Deactivate rule' }));
    expect(onConfirmDeactivate).toHaveBeenCalledTimes(1);
  });

  it('with no rules to compare against, states Not stated and offers the write', async () => {
    api.captureRuleImpact.mockImplementationOnce(() =>
      Promise.resolve({ ...summary(['00gFAKETARGET1']), emptyRuleInventory: true }),
    );
    const onConfirmDeactivate = vi.fn();
    confirm({ onConfirmDeactivate });
    await userEvent.click(dialog().getByRole('button', { name: 'Preview impact' }));
    expect(await dialog().findAllByRole('button', { name: 'Not stated' })).toHaveLength(2);
    await userEvent.click(dialog().getByRole('button', { name: 'Deactivate rule' }));
    expect(onConfirmDeactivate).toHaveBeenCalledTimes(1);
  });

  it('hands focus to the count when a read pressed in the confirm lands', async () => {
    api.captureRuleImpact.mockImplementationOnce(() =>
      Promise.resolve(summary(['00gFAKETARGET1'])),
    );
    confirm();
    await userEvent.click(dialog().getByRole('button', { name: 'Preview impact' }));
    const count = await dialog().findByText('2');
    expect(count).toHaveFocus();
  });
});
