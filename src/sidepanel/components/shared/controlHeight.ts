/**
 * @module sidepanel/components/shared/controlHeight
 * @description The minimum height of each `Button` size, shared by every control that sits
 * beside a button in one row (`PickerField`), so the two line up by construction, and the fixed
 * height a two-line `Button` holds.
 *
 * @see docs/components.md
 */

/** A control size on `Button`'s scale: `xs` 24px, `sm` 36px, `md` 40px, `lg` 56px. */
export type ControlSize = 'xs' | 'sm' | 'md' | 'lg';

/** Minimum height per {@link ControlSize}. */
export const CONTROL_MIN_HEIGHT: Record<ControlSize, string> = {
  xs: 'min-h-6',
  sm: 'min-h-9',
  md: 'min-h-10',
  lg: 'min-h-14',
};

/**
 * Fixed height per {@link ControlSize}, border included: what a two-line `Button` holds, so its
 * second line can never push it past a single-line control of the same size.
 */
export const CONTROL_HEIGHT: Record<ControlSize, string> = {
  xs: 'h-6',
  sm: 'h-9',
  md: 'h-10',
  lg: 'h-14',
};
