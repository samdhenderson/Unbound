/**
 * @module sidepanel/components/activity/bucketLabel
 * @description The short name the activity bar gives a rate-limit bucket.
 */
import { WORKFLOWS_BUCKET } from '../../../shared/scheduler/rateLimitDetector';

/** `/api/v1/users` reads as `users`; the one Workflows bucket reads as `workflows`. */
export function bucketLabel(bucket: string): string {
  return bucket === WORKFLOWS_BUCKET ? 'workflows' : bucket.replace(/^\/api\/v1\//, '');
}
