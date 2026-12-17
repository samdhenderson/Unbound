/**
 * @module sidepanel/components/shared/Switch
 * @description An on/off switch with its visible label: a `role="switch"` button whose
 * `aria-checked` is the state, for a view setting that changes what is shown.
 *
 * @remarks
 * - A raw `<button>` under the documented `docs/components.md` exception: `Button` carries no
 *   `role="switch"` or `aria-checked`. Space and Enter toggle it, as on any button.
 * - Not a filter: a filter toggle is `FilterPill` (`aria-pressed`).
 * - At least 24px tall (`min-h-6`, the `xs` button tier), so the target meets WCAG 2.5.8.
 *
 * @see docs/components.md
 */
import React from 'react';

/** Props for {@link Switch}. */
export interface SwitchProps {
  /** Whether the switch is on. */
  checked: boolean;
  /** Called with the next state. */
  onChange: (checked: boolean) => void;
  /** The visible label, which is also the accessible name. */
  label: string;
  className?: string;
}

/**
 * A labelled on/off switch.
 *
 * @example
 * ```tsx
 * <Switch label="Raw expression" checked={showRaw} onChange={setShowRaw} />
 * ```
 */
const Switch: React.FC<SwitchProps> = ({ checked, onChange, label, className = '' }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`inline-flex min-h-6 shrink-0 items-center gap-2 rounded-md text-xs font-medium text-neutral-700 focus:outline-2 focus:outline-offset-2 focus:outline-primary ${className}`}
  >
    <span>{label}</span>
    <span
      aria-hidden="true"
      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-(--dur-instant) ${checked ? 'bg-primary' : 'bg-neutral-500'}`}
    >
      <span
        className={`h-3 w-3 rounded-full bg-white transition-transform duration-(--dur-quick) ease-(--ease-standard) ${checked ? 'translate-x-3.5' : 'translate-x-0.5'}`}
      />
    </span>
  </button>
);

export default Switch;
