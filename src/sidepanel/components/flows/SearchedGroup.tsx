/**
 * @module sidepanel/components/flows/SearchedGroup
 * @description Names the group a search is the whole id of, when the panel's org index knows it.
 */
import React from 'react';
import { EntityLink } from '../shared';
import { oktaIdKind } from '../../../shared/utils/oktaId';
import { useOrgEntityIndexIfMounted } from '../../contexts/OrgEntityIndexContext';

/** Nothing for any other search, and nothing for an id the index does not hold. */
const SearchedGroup: React.FC<{ query: string }> = ({ query }) => {
  const index = useOrgEntityIndexIfMounted();
  if (!index || oktaIdKind(query) !== 'group') return null;
  const found = index.lookup('group', query);
  if (found.status !== 'hit') return null;
  return (
    <p className="text-sm text-neutral-900">
      This ID is the group <EntityLink type="group" id={query} name={found.entity.name} />
    </p>
  );
};

export default SearchedGroup;
