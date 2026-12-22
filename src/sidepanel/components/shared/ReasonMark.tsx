/**
 * @module sidepanel/components/shared/ReasonMark
 * @description A short mark that carries a reason: the word (or badge) on screen, an info glyph,
 * and the reason in a `Tooltip` on hover, focus and tap. For a withheld value or any mark whose
 * meaning needs its cause (`docs/claims.md`: name the absence and why).
 *
 * @remarks
 * - The trigger is a real button with a 24px minimum hit area, so the reason is reachable by
 *   keyboard and touch, not only by a mouse hovering a `title`.
 * - The reason is the button's accessible description through one visually hidden node, read
 *   once. The tooltip chip shows the same words to sighted users and is not wired a second time.
 * - It names nothing on its own: the visible content is the accessible name, so keep it to a
 *   word or two, or a `Badge`.
 *
 * @see docs/components.md
 */
import React, { useId } from 'react';
import Icon from './Icon';
import Tooltip from './Tooltip';

/** How the mark's text reads. */
export type ReasonMarkTone = 'plain' | 'withheld' | 'danger';

/** Props for {@link ReasonMark}. */
export interface ReasonMarkProps {
  /** What shows: a short word, or a `Badge`. It is the accessible name. */
  children: React.ReactNode;
  /** Why: one plain sentence, shown in the tooltip and read as the description. */
  reason: string;
  /**
   * `withheld` is the non-answer register (muted italic), `danger` a failure, `plain` leaves
   * the children's own styling (a `Badge`). Defaults to `withheld`.
   */
  tone?: ReasonMarkTone;
  /** Text size of the mark. `lg` stands in for a large number. Defaults to `sm`. */
  size?: 'sm' | 'lg';
  /** Show the info glyph. Defaults to `true`; turn it off when the content already signals it. */
  glyph?: boolean;
}

const TONE: Record<ReasonMarkTone, string> = {
  plain: '',
  withheld: 'italic text-neutral-600',
  danger: 'text-danger-text',
};

const SIZE = { sm: 'text-xs', lg: 'text-lg leading-8' } as const;

/**
 * @example
 * ```tsx
 * <ReasonMark reason="The org's default user type was not read.">Not stated</ReasonMark>
 * ```
 */
const ReasonMark: React.FC<ReasonMarkProps> = ({
  children,
  reason,
  tone = 'withheld',
  size = 'sm',
  glyph = true,
}) => {
  const reasonId = useId();
  return (
    <>
      <Tooltip label={reason} multiline>
        {(trigger) => (
          <button
            type="button"
            onPointerEnter={trigger.onPointerEnter}
            onPointerLeave={trigger.onPointerLeave}
            onFocus={trigger.onFocus}
            onBlur={trigger.onBlur}
            aria-describedby={reasonId}
            className={`inline-flex min-h-6 max-w-full cursor-help items-center gap-1 rounded-sm whitespace-nowrap focus:outline-2 focus:outline-offset-2 focus:outline-primary ${TONE[tone]} ${SIZE[size]}`}
          >
            {children}
            {glyph && (
              <Icon
                type="info"
                size={size === 'lg' ? 'sm' : 'xs'}
                className="shrink-0 not-italic opacity-80"
              />
            )}
          </button>
        )}
      </Tooltip>
      <span id={reasonId} className="sr-only">
        {reason}
      </span>
    </>
  );
};

export default ReasonMark;
