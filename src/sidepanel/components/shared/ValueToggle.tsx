/**
 * @module sidepanel/components/shared/ValueToggle
 * @description A value in a card that can be pressed to filter by it, and lights with its copies.
 *
 * @remarks
 * - With `onPress` it is a toggle button (`aria-pressed`). Without, it is a plain `<span>` that
 *   looks the same and still lights: long text, or a value that cannot be filtered by.
 * - `lit` and `pressed` are separate, because a value lights when a copy of it is pointed at.
 * - The children are the accessible name. Say what pressing does through `describedBy`.
 *
 * @see docs/components.md
 */
import React from 'react';

/** `pill` is a value one step hands to another, `chip` typed text, `mono` an id with no box. */
export type ValueToggleLook = 'pill' | 'chip' | 'mono';

/** Props for {@link ValueToggle}. */
export interface ValueToggleProps {
  look: ValueToggleLook;
  children: React.ReactNode;
  /** Paint it filled. */
  lit?: boolean;
  /** Whether this exact value is the one filtered by. */
  pressed?: boolean;
  /** Omit for a value that cannot be pressed. */
  onPress?: (button: HTMLElement) => void;
  /** Called as the pointer or keyboard focus reaches and leaves it. */
  onPoint?: (on: boolean) => void;
  /** `id` of the text that says what pressing does. */
  describedBy?: string;
  /** Layout classes only. */
  className?: string;
}

const lookClasses: Record<ValueToggleLook, string> = {
  pill: 'inline-flex items-center gap-1.5 rounded-xl border py-0.5 align-middle text-xs font-semibold',
  chip: 'whitespace-pre-wrap rounded-sm box-decoration-clone px-1 py-0.5',
  mono: 'rounded-sm py-0.5 font-mono text-xs',
};

const restClasses: Record<ValueToggleLook, string> = {
  pill: 'border-neutral-400 bg-white text-neutral-900',
  chip: 'bg-neutral-100',
  mono: '',
};

const litClasses: Record<ValueToggleLook, string> = {
  pill: 'border-primary bg-primary text-white',
  chip: 'bg-primary text-white',
  mono: 'bg-primary text-white',
};

/** The pseudo-element makes a 22px pill a 24px target. */
const pressClasses =
  'relative cursor-pointer text-left transition-colors duration-(--dur-instant) ' +
  'before:absolute before:inset-x-0 before:-inset-y-0.5 ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

const ValueToggle: React.FC<ValueToggleProps> = ({
  look,
  children,
  lit = false,
  pressed = false,
  onPress,
  onPoint,
  describedBy,
  className = '',
}) => {
  const classes = `max-w-full wrap-anywhere ${lookClasses[look]} ${lit ? litClasses[look] : restClasses[look]}`;
  if (!onPress) return <span className={`${classes} ${className}`}>{children}</span>;
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-describedby={describedBy}
      onClick={(event) => onPress(event.currentTarget)}
      onPointerEnter={() => onPoint?.(true)}
      onPointerLeave={() => onPoint?.(false)}
      onFocus={() => onPoint?.(true)}
      onBlur={() => onPoint?.(false)}
      className={`${classes} ${pressClasses} ${className}`}
    >
      {children}
    </button>
  );
};

export default ValueToggle;
