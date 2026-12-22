/**
 * @module sidepanel/components/users/UserProfilePane.passwordProvider.test
 * @description The Profile pane's `Password checked by` row: shown for any reported provider,
 * absent when none is.
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import UserProfilePane from './UserProfilePane';
import type { ProfileDisplayConfig } from '../../../shared/storage/profileDisplayStore';

const CONFIG: ProfileDisplayConfig = {
  layout: 'rows',
  showApiNames: false,
  showRuleChips: true,
  showEmpty: false,
  categories: [],
  assign: {},
  attrOrder: [],
  hidden: {},
};

describe('UserProfilePane password provider row', () => {
  it('shows the provider and its note', () => {
    render(
      <UserProfilePane
        attributes={[]}
        config={CONFIG}
        ruleReads={undefined}
        passwordProvider={{ kind: 'import', value: 'Okta', note: 'Password imported as a hash' }}
      />,
    );

    expect(screen.getByText('Password checked by')).toBeInTheDocument();
    expect(screen.getByText('Password imported as a hash')).toBeInTheDocument();
  });

  it('renders no row when Okta reported no provider', () => {
    render(<UserProfilePane attributes={[]} config={CONFIG} ruleReads={undefined} />);

    expect(screen.queryByText('Password checked by')).not.toBeInTheDocument();
  });
});
