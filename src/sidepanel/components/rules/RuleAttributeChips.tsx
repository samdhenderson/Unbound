/**
 * @module sidepanel/components/rules/RuleAttributeChips
 * @description The profile attributes a rule's condition reads, as chips: the *When* card's
 * "Reads" row and a conflict's shared attributes. Each is a primary `Badge` in the identifier
 * face.
 *
 * @see docs/components.md
 */
import React from 'react';
import { Badge } from '../shared';

/** Props for {@link RuleAttributeChips}. */
export interface RuleAttributeChipsProps {
  /** Attribute names. Tenant-authored, rendered as text. */
  attributes: readonly string[];
}

/** The chips; nothing for an empty list. */
const RuleAttributeChips: React.FC<RuleAttributeChipsProps> = ({ attributes }) =>
  attributes.length === 0 ? null : (
    <ul className="flex flex-wrap gap-(--sp-inline)">
      {attributes.map((attr) => (
        <li key={attr} className="max-w-full">
          <Badge variant="primary" className="font-mono">
            {attr}
          </Badge>
        </li>
      ))}
    </ul>
  );

export default RuleAttributeChips;
