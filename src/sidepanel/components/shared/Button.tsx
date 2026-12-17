/**
 * @module sidepanel/components/shared/Button
 * @description The text button. Use it for any clickable action that has a label, in six variants and four sizes, with an optional icon, spinner, badge and full-width layout.
 *
 * @remarks
 * - Icon-only: use `IconButton`. Filter toggle: use `FilterPill`.
 * - A button that shows and hides a region passes `expanded` and `controls`.
 * - `disabled` is the native attribute: dimmed, click-proof, and out of the tab order. Use it only when nothing needs to be said.
 * - `unavailableReason` keeps the button focusable and says why. It renders `aria-disabled`, wires the sentence as the accessible description, and suppresses the click in the handler, because `aria-disabled` does not stop one. Same contract as `FilterPill.unavailableReason`.
 * - `sublabel` sets a small second line under the label (a read's cost). A two-line button holds its size's fixed height, border included, and keeps its width while `loading`; `xs` cannot take one. The line is capped at 128px and truncates.
 * - The sublabel is part of the accessible name, unless a `title` is given: the title is then the accessible description and carries the fact in full, so the line is hidden from assistive tech rather than announced twice.
 * - A two-line button keeps its focus while `loading`: it is `aria-disabled` and `aria-busy` with the click suppressed, not natively disabled, so a keyboard press does not drop focus to the page.
 *
 * @see docs/components.md
 */
import React, { useId } from 'react';
import Icon, { type IconType } from '../shared/Icon';
import LoadingSpinner from './LoadingSpinner';
import { CONTROL_HEIGHT, CONTROL_MIN_HEIGHT, type ControlSize } from './controlHeight';

/**
 * Visual treatments: `secondary` is the default; `danger`/`success` carry semantic
 * colour; `ghost` is a chromeless box that keeps its padding; `link` drops its
 * horizontal padding and reads as a phrase in running text. Never use `link` to
 * make a verb quieter: a verb gets `secondary`, and the size scale makes it quiet.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'success' | 'link';
/**
 * Size scale, by minimum height: `xs` 24px, `sm` 36px, `md` 40px, `lg` 56px.
 *
 * `xs` is the recessed tier, reserved for permanent furniture whose height is a
 * standing cost to the rest of the screen: the selection register's controls and
 * the docked `ActivityBar`'s Cancel. A tight action row uses the `ActionBar`
 * overflow tier instead.
 */
export type ButtonSize = ControlSize;

/** The sizes tall enough for a second line: `xs` (24px) is not. */
export type TwoLineButtonSize = Exclude<ButtonSize, 'xs'>;

interface ButtonBaseProps {
  /** Button label content. */
  children: React.ReactNode;
  /** Visual treatment. Defaults to `secondary`. */
  variant?: ButtonVariant;
  /** Optional icon glyph rendered alongside the label (hidden while `loading`). */
  icon?: IconType;
  /** Which side of the label the icon sits on. Defaults to `left`. */
  iconPosition?: 'left' | 'right';
  /**
   * Natively disables the button: dimmed, click-proof, and skipped by Tab. Only for
   * a button that needs no explanation; when there is a reason to state, use
   * {@link ButtonProps.unavailableReason}.
   */
  disabled?: boolean;
  /**
   * Why this button cannot be used, as one plain sentence. Present means the button
   * stands down: dimmed, `aria-disabled`, click suppressed, but still focusable,
   * with this sentence as its accessible description. Absent means the button is
   * operable. Opt-in; `disabled` is unchanged.
   */
  unavailableReason?: string;
  /** When true, shows a spinner and disables the button (also disabled when `disabled`). */
  loading?: boolean;
  onClick?: () => void;
  /** Native button type. Defaults to `button` (does not submit forms). */
  type?: 'button' | 'submit' | 'reset';
  className?: string;
  /** Stretch to fill the container width. */
  fullWidth?: boolean;
  /** Optional count/badge pill rendered at the trailing edge (e.g. unread count). */
  badge?: string;
  /** Native `title` tooltip; on a button with content it is also the accessible description. */
  title?: string;
  /** For a labelled disclosure trigger, reflected as `aria-expanded`. Pair with {@link ButtonProps.controls}. */
  expanded?: boolean;
  /** `id` of the region this button shows or hides, reflected as `aria-controls`. */
  controls?: string;
  /**
   * Overrides the accessible name. Only for a button whose visible text is a
   * noun and whose verb lives in the surrounding layout; never to restate the
   * label. A `title` cannot substitute: on an element with content it becomes
   * the accessible description, not the name.
   */
  ariaLabel?: string;
  /**
   * ARIA role, for a button that is an item of a composite widget rather than a
   * free-standing control: `menuitem` inside a `role="menu"` (the launchpad).
   * Pair it with `tabIndex={-1}`: a menu moves focus between its items itself.
   */
  role?: 'menuitem';
  /**
   * `-1` takes the button out of the tab order, for an item whose composite
   * widget manages focus programmatically. Omit for an ordinary button.
   */
  tabIndex?: -1;
}

/** Size, and the second line only the sizes from `sm` up can hold. */
type ButtonSizing =
  | {
      /** Size scale. Defaults to `md`. */
      size?: ButtonSize;
      sublabel?: undefined;
    }
  | {
      /** Size scale. Defaults to `md`. */
      size?: TwoLineButtonSize;
      /**
       * A small second line under the label, such as the cost a read spends ("1 request").
       * Read as part of the accessible name.
       */
      sublabel: string;
    };

/** Props for {@link Button}. */
export type ButtonProps = ButtonBaseProps & ButtonSizing;

const variantClasses: Record<ButtonVariant, string> = {
  primary: `
    bg-primary hover:bg-primary-dark
    text-white font-semibold
    disabled:bg-primary-highlight aria-disabled:bg-primary-highlight disabled:text-neutral-400 aria-disabled:text-neutral-400
  `,
  secondary: `
    bg-white hover:bg-neutral-50
    text-neutral-900 font-medium
    border border-neutral-200 hover:border-neutral-500
    disabled:bg-neutral-50 aria-disabled:bg-neutral-50 disabled:text-neutral-400 aria-disabled:text-neutral-400 disabled:border-neutral-200 aria-disabled:border-neutral-200
  `,
  danger: `
    bg-danger hover:bg-danger-text
    text-white font-semibold
    disabled:bg-danger-light aria-disabled:bg-danger-light disabled:text-neutral-400 aria-disabled:text-neutral-400
  `,
  success: `
    bg-success hover:bg-success-text
    text-white font-semibold
    disabled:bg-success-light aria-disabled:bg-success-light disabled:text-neutral-400 aria-disabled:text-neutral-400
  `,
  ghost: `
    bg-transparent hover:bg-neutral-50
    text-neutral-700 font-medium
    disabled:text-neutral-400 aria-disabled:text-neutral-400
  `,
  link: `
    bg-transparent
    text-primary-text hover:text-primary-dark hover:underline underline-offset-2
    font-medium
    transition-colors duration-(--dur-instant)
    disabled:text-neutral-400 aria-disabled:text-neutral-400 disabled:no-underline aria-disabled:no-underline
  `,
};

/** Horizontal padding per size. Held apart from `sizeClasses` because `link` is charged none of it. */
const sizePaddingX: Record<ButtonSize, string> = {
  xs: 'px-2',
  sm: 'px-3',
  md: 'px-4',
  lg: 'px-4',
};

const sizeClasses: Record<ButtonSize, string> = {
  xs: 'text-xs',
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-base',
};

/** Vertical padding of a one-line button. A two-line one centres in a fixed height instead. */
const sizePaddingY: Record<ButtonSize, string> = {
  xs: 'py-0.5',
  sm: 'py-1.5',
  md: 'py-2',
  lg: 'py-3',
};

/**
 * Line height of the label above a sublabel. With the sublabel's 12px line the pair fits
 * inside the fixed height less a border: 28 of 34px at `sm`, 32 of 38 at `md`, 36 of 54 at `lg`.
 */
const labelLeading: Record<TwoLineButtonSize, string> = {
  sm: 'leading-4',
  md: 'leading-5',
  lg: 'leading-6',
};

/** The glyph size that rides with each button size. */
const iconSize = (size: ButtonSize): 'xs' | 'sm' | 'md' =>
  size === 'xs' ? 'xs' : size === 'sm' ? 'sm' : 'md';

const Button: React.FC<ButtonProps> = (props) => {
  const {
    children,
    variant = 'secondary',
    size = 'md',
    icon,
    iconPosition = 'left',
    disabled = false,
    unavailableReason,
    loading = false,
    onClick,
    type = 'button',
    className = '',
    fullWidth = false,
    badge,
    title,
    expanded,
    controls,
    ariaLabel,
    role,
    tabIndex,
  } = props;
  const reasonId = useId();
  const unavailable = unavailableReason !== undefined;
  // A `link` takes no horizontal padding, no press scale, and justifies from its start edge.
  const isLink = variant === 'link';
  // Narrowed from the props union, so the second line exists only on a size that holds it.
  const twoLine =
    props.sublabel === undefined ? null : { sublabel: props.sublabel, size: props.size ?? 'md' };
  // A two-line button spins in place and keeps its focus (see the module remarks).
  const busy = loading && twoLine !== null && !disabled;

  const baseClasses = `
    inline-flex items-center gap-2
    ${isLink ? 'justify-start rounded-sm' : `justify-center rounded-md ${unavailable || busy ? '' : 'press active:brightness-90'}`}
    disabled:cursor-not-allowed aria-disabled:cursor-not-allowed
    focus:outline-2 focus:outline-offset-2 focus:outline-primary
    ${variantClasses[variant]}
    ${isLink ? '' : sizePaddingX[size]}
    ${twoLine ? `relative py-0 ${CONTROL_HEIGHT[twoLine.size]}` : `${sizePaddingY[size]} ${CONTROL_MIN_HEIGHT[size]}`}
    ${sizeClasses[size]}
    ${fullWidth ? 'w-full' : ''}
  `
    .trim()
    .replace(/\s+/g, ' ');

  return (
    <>
      <button
        // `aria-disabled` blocks neither a click nor a form submit, so a stood-down
        // button is never a submit button and its handler is withheld here.
        type={unavailable || busy ? 'button' : type}
        onClick={unavailable || busy ? undefined : onClick}
        disabled={disabled || (loading && !busy)}
        aria-disabled={unavailable || busy || undefined}
        aria-busy={busy || undefined}
        aria-describedby={unavailable ? reasonId : undefined}
        className={`${baseClasses} ${className}`}
        title={title}
        aria-label={ariaLabel}
        aria-expanded={expanded}
        aria-controls={controls}
        role={role}
        tabIndex={tabIndex}
        style={{ fontFamily: 'var(--font-heading)' }}
      >
        {loading && twoLine && (
          // Over the label rather than beside it, so the button keeps its width.
          <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
            <LoadingSpinner size={size === 'lg' ? 'md' : 'sm'} tone="current" />
          </span>
        )}
        {loading && !twoLine && (
          // Decorative here: the button's own name must stay its label, and the
          // spinner's `role="status"` / "Loading" name would otherwise fold into it.
          <span aria-hidden="true" className="inline-flex shrink-0">
            <LoadingSpinner size={size === 'lg' ? 'md' : 'sm'} tone="current" />
          </span>
        )}
        {!loading && icon && iconPosition === 'left' && <Icon type={icon} size={iconSize(size)} />}
        {/*
        `display: contents` keeps a lone string as one flex item while letting real
        element children join the button's own flex row. A plain `<span>` opened a
        nested inline context, and Tailwind's preflight `display: block` on `<svg>`
        then pushed a caller-passed `<Icon>` onto its own line.
      */}
        {twoLine === null ? (
          <span className="contents">{children}</span>
        ) : (
          // The sublabel takes the label's colour, so it holds the label's contrast on
          // every variant; only its size and weight step down. Transparent, not hidden,
          // while loading: the name stays, and so does the width.
          <span className={`flex min-w-0 flex-col items-center ${loading ? 'opacity-0' : ''}`}>
            <span className={labelLeading[twoLine.size]}>{children}</span>{' '}
            <span
              className="max-w-32 truncate text-[10px] leading-3 font-normal"
              aria-hidden={title === undefined ? undefined : true}
            >
              {twoLine.sublabel}
            </span>
          </span>
        )}
        {!loading && icon && iconPosition === 'right' && <Icon type={icon} size={iconSize(size)} />}
        {badge && (
          <span className="ml-1 px-2 py-0.5 rounded-full text-xs font-bold bg-danger text-white">
            {badge}
          </span>
        )}
      </button>
      {unavailable && (
        <span id={reasonId} className="sr-only">
          {unavailableReason}
        </span>
      )}
    </>
  );
};

export default Button;
