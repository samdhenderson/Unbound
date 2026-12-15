/**
 * @module sidepanel/components/users/MembershipReadsLine
 * @description `Reads <group>` with a source chip, when the rule credited with a membership
 * reads an imported group by id. See `docs/features.md` ("Group membership sources").
 */
import React, { useMemo } from 'react';
import { Badge, type GroupNameResolver, type GroupSourceResolver } from '../shared';
import {
  attributionNamesRules,
  isDeducedAttribution,
} from '../../../shared/utils/membershipAnalysis';
import { conditionExpressionOf } from '../../../shared/membership/ruleExpression';
import { extractReferencedGroupIds } from '../../../shared/rules/groupRuleIndex';
import type { GroupMembership } from '../../../shared/types';

/** Props for {@link MembershipReadsLine}. */
export interface MembershipReadsLineProps {
  /** The membership whose credited rules are read. */
  membership: GroupMembership;
  /** Names group ids; a group it cannot name is left out. */
  resolveGroupName?: GroupNameResolver;
  /** Names imported groups' source apps; a group it does not answer for is left out. */
  resolveGroupSource?: GroupSourceResolver;
}

/** One imported group a credited rule reads. */
interface ReadGroup {
  id: string;
  name: string;
  source: string;
}

/**
 * The rules this membership credits: Okta's own list when it answered, the
 * classifier's when its attribution names rules outright, otherwise none.
 */
function creditedRules(membership: GroupMembership): GroupMembership['rules'] {
  const { provenance, rules, attribution } = membership;
  if (provenance) {
    const ids = new Set(provenance.rules.map((rule) => rule.id));
    return rules.filter((rule) => ids.has(rule.id));
  }
  // A deduced credit stays off this line: the chip would state it as plainly as a proven one.
  return attributionNamesRules(attribution) && !isDeducedAttribution(attribution) ? rules : [];
}

/**
 * One compact line naming each imported group the credited rule reads, with its
 * source. Renders nothing when there is none, or before the lookups have loaded.
 */
const MembershipReadsLine: React.FC<MembershipReadsLineProps> = ({
  membership,
  resolveGroupName,
  resolveGroupSource,
}) => {
  const groups = useMemo<ReadGroup[]>(() => {
    if (!resolveGroupName || !resolveGroupSource) return [];
    const ids = new Set(
      creditedRules(membership).flatMap((rule) =>
        extractReferencedGroupIds(conditionExpressionOf(rule)),
      ),
    );
    const found: ReadGroup[] = [];
    for (const id of ids) {
      const name = resolveGroupName(id);
      const source = resolveGroupSource(id);
      if (name && source) found.push({ id, name, source });
    }
    return found;
  }, [membership, resolveGroupName, resolveGroupSource]);

  if (groups.length === 0) return null;

  return (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-(--sp-inline) gap-y-0.5 text-xs text-neutral-600">
      <span>Reads</span>
      {groups.map((group) => (
        <span key={group.id} className="inline-flex min-w-0 items-center gap-1">
          <span className="break-words font-medium text-neutral-700">{group.name}</span>
          <Badge>{group.source}</Badge>
        </span>
      ))}
    </p>
  );
};

export default MembershipReadsLine;
