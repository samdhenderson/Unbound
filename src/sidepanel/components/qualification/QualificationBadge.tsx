/**
 * @module sidepanel/components/qualification/QualificationBadge
 * @description One qualification mark as a `Badge`: the short word on screen, and a badge that
 * names an absence carries its reason as the `title` and as screen-reader text.
 *
 * @see docs/claims.md
 */
import React from 'react';
import { Badge } from '../shared';
import type { HeadlinePresentation } from './qualificationText';

/** A {@link HeadlinePresentation}, rendered. */
const QualificationBadge: React.FC<{ mark: HeadlinePresentation }> = ({ mark }) => (
  <Badge variant={mark.variant} title={mark.reason ?? mark.title}>
    {mark.label}
    {mark.reason !== undefined && <span className="sr-only">. {mark.reason}</span>}
  </Badge>
);

export default QualificationBadge;
