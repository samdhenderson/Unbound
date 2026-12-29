/**
 * @module sidepanel/components/shared/LinkChip
 * @description The chip that opens what it names: a type glyph, the name and a chevron.
 *
 * @remarks It draws 22px tall but takes the pointer over 24px (WCAG 2.5.8): a pseudo-element extends
 * its hit area a pixel above and below. Use `EntityLink` for an Okta entity.
 *
 * @see docs/component-primitives.md
 */
import React from 'react';
import Icon, { type IconType } from './Icon';

/** Props for {@link LinkChip}. */
export interface LinkChipProps {
  icon: IconType;
  /** What it opens. Untrusted text: it is escaped, and cut after two lines. */
  name: string;
  onClick: () => void;
  /** `sm` (default) in running text; `md` as a list row's primary line. */
  size?: 'sm' | 'md';
  /** Overrides the accessible name. It must contain {@link LinkChipProps.name}. */
  ariaLabel?: string;
  /** Native tooltip. Defaults to the name, which can be cut. */
  title?: string;
  /** Layout classes only. */
  className?: string;
  testId?: string;
}

const sizeClasses = {
  sm: 'text-xs font-medium text-primary-text',
  md: 'text-sm font-semibold text-neutral-900',
};

const LinkChip: React.FC<LinkChipProps> = ({
  icon,
  name,
  onClick,
  size = 'sm',
  ariaLabel,
  title = name,
  className = '',
  testId,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={ariaLabel}
    title={title}
    data-testid={testId}
    className={`
      inline-flex max-w-full items-center gap-1 ${sizeClasses[size]}
      relative before:absolute before:inset-x-0 before:-inset-y-px
      rounded-md border border-primary-highlight bg-primary-light px-2 py-0.5
      hover:bg-primary-highlight
      transition-colors duration-(--dur-instant)
      focus:outline-2 focus:outline-offset-2 focus:outline-primary
      ${className}
    `
      .trim()
      .replace(/\s+/g, ' ')}
  >
    <Icon type={icon} size="xs" className="shrink-0" />
    <span className="line-clamp-2 min-w-0 break-words text-left">{name}</span>
    <Icon type="chevron-right" size="xs" className="shrink-0 opacity-60" />
  </button>
);

export default LinkChip;
