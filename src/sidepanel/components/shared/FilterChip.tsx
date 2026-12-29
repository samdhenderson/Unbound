/**
 * @module sidepanel/components/shared/FilterChip
 * @description One filter in force, in its pill's words, with a button that removes it.
 *
 * @see docs/component-primitives.md
 */
import React from 'react';
import Icon from './Icon';
import IconButton from './IconButton';

/** Props for {@link FilterChip}. */
export interface FilterChipProps {
  /** The axis and its value, as the pill says them: `Type: Helper`. Cut short when too long. */
  label: string;
  onRemove: () => void;
}

/** Small chip for showing an active filter, with a remove button. */
const FilterChip: React.FC<FilterChipProps> = ({ label, onRemove }) => (
  <span className="inline-flex max-w-full items-center gap-1 px-2 py-1 bg-primary-light text-primary-text rounded-full text-xs font-medium border border-primary-highlight">
    <span className="min-w-0 truncate" title={label}>
      {label}
    </span>
    <IconButton
      label={`Remove ${label}`}
      onClick={onRemove}
      variant="ghost"
      size="sm"
      className="rounded-full"
    >
      <Icon type="close" size="xs" />
    </IconButton>
  </span>
);

export default FilterChip;
