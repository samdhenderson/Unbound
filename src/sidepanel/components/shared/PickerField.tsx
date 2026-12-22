/**
 * @module sidepanel/components/shared/PickerField
 * @description A field-shaped button that shows the current choice and opens a picker dialog:
 * the value (or a placeholder) on the left, a chevron on the right.
 *
 * @remarks
 * - A raw `<button>` under the documented `docs/components.md` exception: it draws a field, which
 *   no `Button` variant does, and it announces the dialog it opens (`aria-haspopup="dialog"`).
 * - Sized on `Button`'s height scale (`controlHeight`), with the secondary `Button`'s border, so a
 *   `PickerField` and a `Button` of one size are the same height and edge side by side.
 * - The accessible name is `label` then the value, so a screen reader hears what is chosen.
 *
 * @see docs/components.md
 */
import React, { useId } from 'react';
import Icon from './Icon';
import { CONTROL_MIN_HEIGHT } from './controlHeight';

/** Height scale, shared with `Button`: `sm` 36px, `md` 40px. */
export type PickerFieldSize = 'sm' | 'md';

/** Props for {@link PickerField}. */
export interface PickerFieldProps {
  /** What the field chooses, as its accessible name ("User"). Not rendered visibly. */
  label: string;
  /** The current choice. Absent shows the placeholder. Untrusted text is fine: React escapes it. */
  value?: string;
  /** Shown while nothing is chosen. */
  placeholder: string;
  /** Opens the picker. */
  onClick: () => void;
  /** Height scale, matching `Button`'s. Defaults to `sm`. */
  size?: PickerFieldSize;
  /** Native `title`, for a value the field truncates. */
  title?: string;
}

const sizeClasses: Record<PickerFieldSize, string> = {
  sm: `${CONTROL_MIN_HEIGHT.sm} px-3 text-xs`,
  md: `${CONTROL_MIN_HEIGHT.md} px-3 text-sm`,
};

/**
 * A field that opens a picker.
 *
 * @example
 * ```tsx
 * <PickerField label="User" value={name} placeholder="Choose a user" onClick={picker.open} />
 * ```
 */
const PickerField: React.FC<PickerFieldProps> = ({
  label,
  value,
  placeholder,
  onClick,
  size = 'sm',
  title,
}) => {
  const id = useId();
  const labelId = `${id}-label`;
  const valueId = `${id}-value`;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-labelledby={`${labelId} ${valueId}`}
      title={title}
      className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-md border border-neutral-200 bg-white text-left transition-colors duration-(--dur-instant) hover:border-neutral-500 focus:outline-2 focus:outline-offset-2 focus:outline-primary ${sizeClasses[size]}`}
      style={{ fontFamily: 'var(--font-primary)' }}
    >
      <span id={labelId} className="sr-only">
        {label}
      </span>
      <span
        id={valueId}
        className={`min-w-0 truncate ${value === undefined ? 'text-neutral-600' : 'font-medium text-neutral-900'}`}
      >
        {value ?? placeholder}
      </span>
      <span aria-hidden="true" className="flex shrink-0 text-neutral-600">
        <Icon type="chevron-down" size="xs" />
      </span>
    </button>
  );
};

export default PickerField;
