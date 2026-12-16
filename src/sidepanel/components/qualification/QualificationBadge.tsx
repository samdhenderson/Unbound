/**
 * @module sidepanel/components/qualification/QualificationBadge
 * @description One qualification mark as a `Badge`: the short word on screen, and a badge that
 * names an absence carries its reason through the shared `ReasonMark` (focusable, tooltip, read
 * once).
 *
 * @see docs/claims.md
 */
import React from 'react';
import { Badge, ReasonMark } from '../shared';
import type { HeadlinePresentation } from './qualificationText';

/** A {@link HeadlinePresentation}, rendered. */
const QualificationBadge: React.FC<{ mark: HeadlinePresentation }> = ({ mark }) =>
  mark.reason === undefined ? (
    <Badge variant={mark.variant} title={mark.title}>
      {mark.label}
    </Badge>
  ) : (
    <ReasonMark reason={mark.reason} tone="plain" glyph={false}>
      <Badge variant={mark.variant}>{mark.label}</Badge>
    </ReasonMark>
  );

export default QualificationBadge;
