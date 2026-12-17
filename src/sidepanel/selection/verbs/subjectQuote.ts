/**
 * @module sidepanel/selection/verbs/subjectQuote
 * @description What reading one qualification subject spends, quoted by the Check that reads it.
 *
 * @see docs/selection-verbs.md
 */
import type { VerbCost } from './types';

/** The user, then a walk of their groups (`loadQualificationSubject`). */
export const SUBJECT_QUOTE: VerbCost = {
  requests: 1,
  walks: [{ count: 1, kind: 'user-membership' }],
  writes: 0,
};
