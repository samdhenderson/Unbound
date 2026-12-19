/**
 * @module shared/rules/conformance/conformanceFixtures
 * @description The fixed users the conformance corpus evaluates, each with its complete group list.
 * Placeholders only. See docs/rule-expression.md, "Conformance corpus".
 */
import type { RuleGroupContext } from '../../ruleEvaluator';
import type { OktaUser } from '../../types';

/** A user the corpus names, and the complete group list the evaluator is given for it. */
export interface ConformanceFixture {
  readonly user: OktaUser;
  readonly groups: RuleGroupContext;
}

const SALES_TEAM = { id: '00gFAKE1', name: 'Sales Team' } as const;
const ADMIN_EAST = { id: '00gFAKE2', name: 'admin-east' } as const;
const ENGINEERING = { id: '00gFAKE3', name: 'Engineering' } as const;

/** Every attribute the corpus reads, set; blank `costCenter` and `nickName`; status ACTIVE. */
const populated: ConformanceFixture = {
  user: {
    id: '00uFAKEA',
    status: 'ACTIVE',
    profile: {
      login: 'ada@example.com',
      email: 'ada@example.com',
      firstName: 'F',
      lastName: 'L',
      nickName: '',
      department: 'Sales',
      city: 'San Francisco',
      countryCode: 'US',
      title: 'VP Engineering',
      costCenter: '',
      employeeNumber: '4521',
      primaryPhone: '555.123.4567',
      salary: 2000000,
      level: 5,
      hasBadge: true,
      isContractor: false,
      favoriteColors: ['blue', 'red'],
      nums: [10, 20, 30],
    },
  },
  groups: [SALES_TEAM, ADMIN_EAST],
};

/** A different value in every attribute populated sets; status SUSPENDED. */
const contrasting: ConformanceFixture = {
  user: {
    id: '00uFAKEB',
    status: 'SUSPENDED',
    profile: {
      login: 'grace@example.com',
      email: 'grace@example.org',
      firstName: 'Grace',
      lastName: 'Grace',
      nickName: 'Gee',
      department: 'Engineering',
      city: 'Berlin',
      countryCode: 'DE',
      title: 'Engineer',
      costCenter: 'CC-9',
      employeeNumber: '100',
      primaryPhone: '555-123-4567',
      salary: 50000,
      level: 2,
      hasBadge: false,
      isContractor: true,
      favoriteColors: ['green'],
      nums: [],
    },
  },
  groups: [ENGINEERING],
};

/** Login, email and names only: every other attribute is unset. Status ACTIVE, in no group. */
const sparse: ConformanceFixture = {
  user: {
    id: '00uFAKEC',
    status: 'ACTIVE',
    profile: {
      login: 'sparse@example.com',
      email: 'sparse@example.com',
      firstName: 'F',
      lastName: 'L',
    },
  },
  groups: [],
};

/** Department `Sales` and the names, nothing else: a true side beside a missing value. */
const partial: ConformanceFixture = {
  user: {
    id: '00uFAKEE',
    status: 'ACTIVE',
    profile: {
      login: 'partial@example.com',
      email: 'partial@example.com',
      firstName: 'F',
      lastName: 'L',
      department: 'Sales',
    },
  },
  groups: [SALES_TEAM],
};

/** The populated profile on a deactivated account. */
const deprovisioned: ConformanceFixture = {
  user: { ...populated.user, id: '00uFAKED', status: 'DEPROVISIONED' },
  groups: populated.groups,
};

/** The corpus's users, by the name a row cites. */
export const CONFORMANCE_FIXTURES = {
  populated,
  contrasting,
  sparse,
  partial,
  deprovisioned,
} as const satisfies Readonly<Record<string, ConformanceFixture>>;

/** The name of a {@link CONFORMANCE_FIXTURES} entry. */
export type ConformanceFixtureName = keyof typeof CONFORMANCE_FIXTURES;
