/**
 * @module sidepanel/components/rules/RuleLifecycleConfirms
 * @description The confirms behind the rule strip's lifecycle verb: what activating or
 * deactivating does, as label and value rows.
 *
 * @remarks
 * - Each states only what Okta documents: an active rule adds every user its condition matches,
 *   a deactivated one stops, and only an inactive rule's condition can be edited. What
 *   deactivating does to existing members is withheld with that reason (`docs/claims.md`).
 * - Deactivate names who this rule alone holds first. The row carries the page's own impact
 *   read, and **Deactivate rule** waits, with its reason on hover, focus and tap, only while that
 *   read has never run or is running. A failed or impossible read states what is unknown and
 *   never blocks turning a rule off.
 * - When a read run from here lands, focus moves to its count, since the button it pressed is
 *   gone.
 * - All state lives in the tab and the rung. This component issues nothing and logs nothing.
 */
import React, { useEffect, useRef } from 'react';
import { Button, Fact, FactList, Modal, Tooltip, type GroupNameResolver } from '../shared';
import ImpactReadButton from './ImpactReadButton';
import ImpactAnswer from './ImpactAnswer';
import WithheldMark from './builder/preview/WithheldMark';
import { WITHHELD_WORD } from './builder/preview/previewCopy';
import type { FormattedRule } from '../../../shared/types';
import type { RuleImpactView } from '../../hooks/useRuleImpact';
import type { VerbCost } from '../../selection/verbs/types';

/** Why Deactivate waits. */
export const DEACTIVATE_WAITS_TEXT = 'Read who this rule alone holds first.';
/** Why what happens to existing members is not stated. */
export const MEMBERS_UNDOCUMENTED_TEXT =
  'Okta doesn’t document what deactivating does to existing members.';

/** Props for {@link RuleLifecycleConfirms}. */
export interface RuleLifecycleConfirmsProps {
  rule: FormattedRule;
  resolveGroupName?: GroupNameResolver;
  /** Whether the activation confirm is armed. */
  isConfirmingActivate: boolean;
  onCancelActivate: () => void;
  onConfirmActivate: () => void;
  /** Whether the deactivation confirm is armed. */
  isConfirmingDeactivate: boolean;
  onCancelDeactivate: () => void;
  onConfirmDeactivate: () => void;
  /** The rung's impact read, shared with its card. */
  impact: RuleImpactView;
  /** What one impact read spends. */
  impactQuote: VerbCost;
  onReadImpact: () => void;
  onCancelImpact: () => void;
  /** Why no impact read can be made (no tab, a Broken rule, every target deleted). */
  impactUnavailableReason?: string;
  /** Why the lifecycle write cannot run (no Okta tab). */
  writeUnavailableReason?: string;
}

/** The target groups, by name, one per line. Text only: a link would leave the dialog. */
const TargetNames: React.FC<{ rule: FormattedRule; resolveGroupName?: GroupNameResolver }> = ({
  rule,
  resolveGroupName,
}) => (
  <ul className="space-y-0.5">
    {rule.groupIds.map((groupId, index) => {
      const listed = rule.groupNames?.[index];
      const name = (listed !== groupId ? listed : undefined) ?? resolveGroupName?.(groupId);
      return (
        <li key={groupId} className="text-sm break-words text-neutral-900">
          {name ?? <span className="font-mono text-xs text-neutral-600">{groupId}</span>}
        </li>
      );
    })}
  </ul>
);

/** A stood-down button whose reason also shows on hover, focus and tap. */
const WithReason: React.FC<{ reason?: string; children: React.ReactNode }> = ({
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

/** The activation and deactivation confirms. */
const RuleLifecycleConfirms: React.FC<RuleLifecycleConfirmsProps> = ({
  rule,
  resolveGroupName,
  isConfirmingActivate,
  onCancelActivate,
  onConfirmActivate,
  isConfirmingDeactivate,
  onCancelDeactivate,
  onConfirmDeactivate,
  impact,
  impactQuote,
  onReadImpact,
  onCancelImpact,
  impactUnavailableReason,
  writeUnavailableReason,
}) => {
  const hasTargets = rule.groupIds.length > 0;
  const canRead = hasTargets && impactUnavailableReason === undefined;
  // Only a read that has never run, or is running, holds Deactivate back.
  const waits = canRead && (impact.status === 'idle' || impact.status === 'loading');
  const deactivateReason = writeUnavailableReason ?? (waits ? DEACTIVATE_WAITS_TEXT : undefined);

  // A read pressed here unmounts its button when it lands: hand focus to the count.
  const body = useRef<HTMLDivElement>(null);
  const previous = useRef(impact.status);
  useEffect(() => {
    const was = previous.current;
    previous.current = impact.status;
    if (!isConfirmingDeactivate || was !== 'loading' || impact.status !== 'done') return;
    body.current?.querySelector<HTMLElement>('[data-impact-count]')?.focus();
  }, [impact.status, isConfirmingDeactivate]);

  return (
    <>
      <Modal
        isOpen={isConfirmingActivate}
        onClose={onCancelActivate}
        title={`Activate ${rule.name}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={onCancelActivate}>
              Cancel
            </Button>
            <WithReason reason={writeUnavailableReason}>
              <Button
                variant="primary"
                size="sm"
                onClick={onConfirmActivate}
                unavailableReason={writeUnavailableReason}
              >
                Activate
              </Button>
            </WithReason>
          </>
        }
      >
        <FactList>
          <Fact label="Adds">Every user the condition matches</Fact>
          <Fact label="To">
            {hasTargets ? (
              <TargetNames rule={rule} resolveGroupName={resolveGroupName} />
            ) : (
              'No groups'
            )}
          </Fact>
          <Fact label="Condition edits">Locked while active</Fact>
        </FactList>
      </Modal>

      <Modal
        isOpen={isConfirmingDeactivate}
        onClose={onCancelDeactivate}
        title={`Deactivate ${rule.name}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={onCancelDeactivate}>
              Cancel
            </Button>
            <WithReason reason={deactivateReason}>
              <Button
                variant="danger"
                size="sm"
                onClick={onConfirmDeactivate}
                unavailableReason={deactivateReason}
              >
                Deactivate rule
              </Button>
            </WithReason>
          </>
        }
      >
        <div ref={body}>
          <FactList>
            <Fact label="Stops adding to">
              {hasTargets ? (
                <TargetNames rule={rule} resolveGroupName={resolveGroupName} />
              ) : (
                'No groups'
              )}
            </Fact>
            {hasTargets && (
              <Fact label="Held only by this rule">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <ImpactAnswer
                    view={impact}
                    size="sm"
                    unavailableReason={impactUnavailableReason}
                  />
                  {canRead && impact.status !== 'done' && (
                    <ImpactReadButton
                      status={impact.status}
                      quote={impactQuote}
                      onRead={onReadImpact}
                      onCancel={onCancelImpact}
                    />
                  )}
                </span>
              </Fact>
            )}
            {hasTargets && (
              <Fact label="What happens to them">
                <WithheldMark word={WITHHELD_WORD.stated} reason={MEMBERS_UNDOCUMENTED_TEXT} />
              </Fact>
            )}
            <Fact label="Condition edits">Allowed once inactive</Fact>
          </FactList>
        </div>
      </Modal>
    </>
  );
};

export default RuleLifecycleConfirms;
