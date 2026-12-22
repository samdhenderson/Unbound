/**
 * @module sidepanel/components/rules/builder/preview/ReasonHover
 * @description Shows a stood-down control's reason in the shared `Tooltip` on hover and focus.
 * The control itself carries the reason as its accessible description (`unavailableReason`), so
 * the chip is for sighted readers only and is not wired a second time.
 *
 * @see docs/components.md
 */
import React from 'react';
import { Tooltip } from '../../../shared';

/** Wraps `children` (a control with `unavailableReason`); without a reason, renders them bare. */
const ReasonHover: React.FC<{ reason: string | undefined; children: React.ReactNode }> = ({
  reason,
  children,
}) =>
  reason === undefined ? (
    <>{children}</>
  ) : (
    <Tooltip label={reason} multiline>
      {(trigger) => (
        <span
          className="inline-flex"
          onPointerEnter={trigger.onPointerEnter}
          onPointerLeave={trigger.onPointerLeave}
          onFocus={trigger.onFocus}
          onBlur={trigger.onBlur}
        >
          {children}
        </span>
      )}
    </Tooltip>
  );

export default ReasonHover;
