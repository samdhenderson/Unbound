/**
 * The rule detail rung's body.
 *
 * Two of these cases are **retargeted** from `RuleCard.test.tsx`, where they
 * pinned the card's memoisation against its expanded body: group names resolve
 * asynchronously, so a rule can be painted with `groupNames` and
 * `allGroupNamesMap` still empty and be handed the resolved set moments later.
 * That body is this view now, so the assertions moved with it, query for query.
 *
 * The rest cover what is new here: that a rule targeting nothing says so, that the
 * *When* card states the rule's dates, that an overlap names the other rule, and that
 * the page builds no Okta link (the retired "In Okta" card's link was built from an
 * unvalidated origin).
 *
 * The target-group cases are scoped to the *Then add to groups* card, because the
 * impact card lists the same targets by row.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RuleDetailView from './RuleDetailView';
import { NavigationProvider } from '../../contexts/NavigationContext';
import type { FormattedRule } from '../../../shared/types';

const TARGET_GROUP_ID = '00gFAKE0000000000TGT';
const CONDITION_GROUP_ID = '00gFAKE0000000000CND';
const ORIGIN = 'https://example.okta.com';

/** A rule whose two referenced groups are known only by id. */
const unresolved: FormattedRule = {
  id: '00rFAKE0000000000001',
  name: 'Engineering auto-assign',
  status: 'ACTIVE',
  condition: 'user.department == "Engineering"',
  conditionExpression: `isMemberOfAnyGroup("${CONDITION_GROUP_ID}")`,
  groupIds: [TARGET_GROUP_ID],
  groupNames: undefined,
  allGroupNamesMap: {},
  userAttributes: ['department'],
  created: '2024-01-01T00:00:00.000Z',
  lastUpdated: '2025-01-01T00:00:00.000Z',
};

/**
 * The same rule once the org snapshot answered. Every other field is identical —
 * the resolution is the only change, which is the update the card's old comparator
 * used to swallow.
 */
const resolved: FormattedRule = {
  ...unresolved,
  groupNames: ['Engineering – All'],
  allGroupNamesMap: { [CONDITION_GROUP_ID]: 'Condition Group' },
};

const strip = {
  tierOpen: false,
  onTierOpenChange: vi.fn(),
  isConfirmingActivate: false,
  onRequestActivate: vi.fn(),
  onCancelActivate: vi.fn(),
  onConfirmActivate: vi.fn(),
  onRequestDeactivate: vi.fn(),
};

/** Group chips only open a group when a navigation host can honour the jump. */
const renderView = (rule: FormattedRule = unresolved, oktaOrigin: string | null = null) =>
  render(
    <NavigationProvider handlers={{ group: vi.fn() }}>
      <RuleDetailView rule={rule} oktaOrigin={oktaOrigin} sticky={false} {...strip} />
    </NavigationProvider>,
  );

/** The *Then add to groups* card. */
const targetsCard = () =>
  within(
    screen.getByRole('heading', { name: 'Then add to groups' }).closest('section') as HTMLElement,
  );

const rerenderView = (rerender: ReturnType<typeof renderView>['rerender'], rule: FormattedRule) =>
  rerender(
    <NavigationProvider handlers={{ group: vi.fn() }}>
      <RuleDetailView rule={rule} oktaOrigin={null} sticky={false} {...strip} />
    </NavigationProvider>,
  );

describe('RuleDetailView', () => {
  it('repaints its target groups when their names arrive after first paint', () => {
    const { rerender } = renderView();

    expect(targetsCard().getByText('Group name not loaded')).toBeInTheDocument();
    expect(
      targetsCard().queryByRole('button', { name: 'Open group Engineering – All' }),
    ).not.toBeInTheDocument();

    rerenderView(rerender, resolved);

    expect(
      targetsCard().getByRole('button', { name: 'Open group Engineering – All' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Group name not loaded')).not.toBeInTheDocument();
  });

  it('repaints a condition-expression group id when its name arrives after first paint', () => {
    const { rerender } = renderView();

    expect(screen.getByText(new RegExp(CONDITION_GROUP_ID))).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Open group Condition Group' }),
    ).not.toBeInTheDocument();

    rerenderView(rerender, resolved);

    expect(screen.getByRole('button', { name: 'Open group Condition Group' })).toBeInTheDocument();
  });

  /*
    An unresolved group must not be printed where a name belongs, or it becomes
    indistinguishable from a group actually called `00gFAKE…`. The gap is stated and the id
    renders as an identifier with its own copy control.
  */
  it('states an unresolved target group rather than printing its id as a name', () => {
    renderView();

    expect(targetsCard().getByText('Group name not loaded')).toBeInTheDocument();
    expect(
      targetsCard().getByRole('button', { name: `Copy group id ${TARGET_GROUP_ID}` }),
    ).toBeInTheDocument();
  });

  /*
    A valid id is a valid destination whether or not this view learned the
    name, so the unresolved half of a target list opens as the resolved half does.
  */
  it('opens an unresolved target group by id', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();

    render(
      <NavigationProvider handlers={{ group: onNavigate }}>
        <RuleDetailView rule={unresolved} oktaOrigin={null} sticky={false} {...strip} />
      </NavigationProvider>,
    );

    await user.click(
      targetsCard().getByRole('button', {
        name: `Group name not loaded — open group ${TARGET_GROUP_ID}`,
      }),
    );

    expect(onNavigate).toHaveBeenCalledWith(TARGET_GROUP_ID);
  });

  it('shows the attributes the condition reads', () => {
    renderView();

    expect(screen.getByText('Reads')).toBeInTheDocument();
    expect(screen.getByText('department')).toBeInTheDocument();
  });

  /*
    A rule that matches users and assigns them nowhere is a finding, not an empty list.
    It is also why the page has no impact card here.
  */
  it('says so when the rule assigns to no groups', () => {
    renderView({ ...unresolved, groupIds: [], groupNames: [] });

    expect(screen.getByText('No target groups')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Held only by this rule' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Group name not loaded')).not.toBeInTheDocument();
  });

  // Retargeted from the "Conflicts" sentence card: the overlap is now a row of data, so the
  // reason sentence gives way to the shared attributes and the shared-group count.
  it('lists a detected overlap with the rule it collides with', () => {
    renderView({
      ...unresolved,
      conflicts: [
        {
          rule1: { id: unresolved.id, name: unresolved.name },
          rule2: { id: '00rFAKE0000000000002', name: 'Contractors auto-assign' },
          reason: 'Both rules use department and assign to 1 shared group(s)',
          severity: 'low',
          affectedGroups: [TARGET_GROUP_ID],
          sharedAttributes: ['costCenter'],
        },
      ],
    });

    expect(screen.getByRole('heading', { name: 'Conflicts' })).toBeInTheDocument();
    expect(screen.getByText('Contractors auto-assign')).toBeInTheDocument();
    expect(screen.getByText('costCenter')).toBeInTheDocument();
    expect(screen.getByText('1 shared group')).toBeInTheDocument();
  });

  /* The other rule is whichever side is not this one: a rule never lists itself. */
  it('names the other rule when this rule is the second side of the overlap', () => {
    renderView({
      ...unresolved,
      conflicts: [
        {
          rule1: { id: '00rFAKE0000000000002', name: 'Contractors auto-assign' },
          rule2: { id: unresolved.id, name: unresolved.name },
          reason: 'Both rules use department and assign to 1 shared group(s)',
          severity: 'low',
          affectedGroups: [TARGET_GROUP_ID],
        },
      ],
    });

    const overlaps = within(
      screen.getByRole('heading', { name: 'Conflicts' }).closest('section') as HTMLElement,
    );
    expect(overlaps.getByText('Contractors auto-assign')).toBeInTheDocument();
    expect(overlaps.queryByText(unresolved.name)).not.toBeInTheDocument();
  });

  it('omits the conflicts section when there are none', () => {
    renderView();
    expect(screen.queryByRole('heading', { name: 'Conflicts' })).not.toBeInTheDocument();
  });

  /*
    The "In Okta" card and its rules-page link are retired: the panel top copies the id,
    and a link built from an unvalidated origin is gone with it, origin or no origin.
  */
  it('builds no Okta link, with or without an org origin', () => {
    const { unmount } = renderView(unresolved, ORIGIN);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText('In Okta')).not.toBeInTheDocument();
    unmount();
    renderView();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('states no dates when neither can be read', () => {
    renderView({ ...unresolved, created: '', lastUpdated: 'not-a-date' });
    expect(screen.queryByText(/^Created/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Updated/)).not.toBeInTheDocument();
  });

  /*
    Retargeted from `ruleIdentity.test.ts`: the header states no timestamps, so the rule's
    Created and Updated dates live in the body (one line at the foot of the *When* card since
    the "In Okta" card went), and one that cannot be read is left out rather than printed as
    `null`.
  */
  it('states when Okta created and last updated the rule, the update with recency', () => {
    renderView();

    const when = within(
      screen.getByRole('heading', { name: 'When' }).closest('section') as HTMLElement,
    );
    expect(when.getByText(/^Created /)).toBeInTheDocument();
    expect(when.getByText(/^Updated .*ago\)$/)).toBeInTheDocument();
    // The separator is decoration, hidden from assistive tech.
    expect(screen.getByText('·')).toHaveAttribute('aria-hidden', 'true');
  });

  it('leaves out a date it cannot read rather than printing null', () => {
    renderView({ ...unresolved, lastUpdated: 'not-a-date' }, ORIGIN);

    expect(screen.getByText(/^Created /)).toBeInTheDocument();
    expect(screen.queryByText(/^Updated/)).not.toBeInTheDocument();
    expect(screen.queryByText(/null|Invalid Date/)).not.toBeInTheDocument();
  });

  /*
    The header carries the rule's name, status and id; the body must not repeat
    any of it.
  */
  it('does not repeat the identity the header already carries', () => {
    renderView();

    expect(screen.queryByText(unresolved.name)).not.toBeInTheDocument();
    // Neither Okta's code nor the panel's word for it.
    expect(screen.queryByText('ACTIVE')).not.toBeInTheDocument();
    expect(screen.queryByText('Active')).not.toBeInTheDocument();
  });
});
