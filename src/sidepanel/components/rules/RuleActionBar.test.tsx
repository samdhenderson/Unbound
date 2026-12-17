/**
 * @module sidepanel/components/rules/RuleActionBar.test
 * @description Which lifecycle verb the rule strip offers per status. Okta neither activates nor
 * deactivates an `INVALID` rule, so a Broken rule must offer neither verb anywhere on the strip.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import RuleActionBar from './RuleActionBar';
import type { FormattedRule } from '../../../shared/types';

const rule = (status: FormattedRule['status']): FormattedRule => ({
  id: '00rFAKE0000000000001',
  name: 'Engineering by department',
  status,
  condition: 'user.department == "Engineering"',
  conditionExpression: 'user.department == "Engineering"',
  groupIds: ['00gFAKE1'],
  userAttributes: ['department'],
  created: '2024-01-15T00:00:00.000Z',
  lastUpdated: '2026-06-01T00:00:00.000Z',
});

const renderBar = (status: FormattedRule['status']) =>
  render(
    <RuleActionBar
      rule={rule(status)}
      onEditCondition={vi.fn()}
      tierOpen
      onTierOpenChange={vi.fn()}
      onRequestActivate={vi.fn()}
      onRequestDeactivate={vi.fn()}
      sticky={false}
    />,
  );

describe('RuleActionBar lifecycle verb', () => {
  it('offers Deactivate rule on the row of an active rule', () => {
    renderBar('ACTIVE');
    expect(screen.getByRole('button', { name: 'Deactivate rule' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Activate rule' })).not.toBeInTheDocument();
  });

  it('offers Activate rule on the row of an inactive rule', () => {
    renderBar('INACTIVE');
    expect(screen.getByRole('button', { name: 'Activate rule' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deactivate rule' })).not.toBeInTheDocument();
  });

  it('offers neither on a Broken (INVALID) rule', () => {
    renderBar('INVALID');
    expect(screen.queryByRole('button', { name: 'Activate rule' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deactivate rule' })).not.toBeInTheDocument();
  });
});
