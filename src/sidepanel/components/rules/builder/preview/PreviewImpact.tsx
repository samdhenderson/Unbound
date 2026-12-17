/**
 * @module sidepanel/components/rules/builder/preview/PreviewImpact
 * @description The "On the target groups" card: for each target group, the Group Push apps the
 * snapshot holds as assigned it and the other rules that also assign into it, with the
 * snapshot's age on the card's header.
 *
 * @remarks
 * - One hop: only what sits on each target group directly. The other-rules label carries
 *   that limit as its reason.
 * - **Read all apps** reads every app assigned each target group (`usePreviewAppsRead`) and
 *   carries its quote in the button, in the header's right slot beside the snapshot's age. Once read, that list replaces the Group Push row for the
 *   group.
 *
 * @see docs/rule-builder.md
 */
import React from 'react';
import {
  Badge,
  Button,
  DetailSection,
  EntityLink,
  ReasonMark,
  type GroupNameResolver,
} from '../../../shared';
import Icon from '../../../shared/Icon';
import { getRelativeTime } from '../../../../../shared/utils/dateFormat';
import { ruleStatusBadge } from '../../../../../shared/ruleUtils';
import type { GroupRuleStatus } from '../../../../../shared/types';
import { costPhrase, costSentence } from '../../../../selection/verbs/costSentence';
import type { ImpactList, PreviewImpact as PreviewImpactModel } from './impactModel';
import type { AppsReadView } from './usePreviewAppsRead';
import {
  ASSIGNED_APPS_TEXT,
  IMPACT_NONE,
  IMPACT_WITHHELD_TEXT,
  SNAPSHOT_NEVER_TEXT,
  ONE_HOP_TEXT,
  SNAPSHOT_WORD,
  snapshotReadText,
  WITHHELD_WORD,
} from './previewCopy';
import WithheldMark from './WithheldMark';

/** The card's title. */
export const IMPACT_TITLE = 'On the target groups';

/** Props for {@link PreviewImpact}. */
export interface PreviewImpactProps {
  /** The one-hop facts per target group. */
  impact: PreviewImpactModel;
  /** Names the group ids. */
  resolveGroupName?: GroupNameResolver;
  /** The full app list's offer, progress or completion; absent offers nothing. */
  appsRead?: AppsReadView;
  /** Spend the offer's quote: read every assigned app. */
  onReadApps?: () => void;
}

/** A non-active rule's status, in the rule list's own words. */
const RuleStatusMark: React.FC<{ status: GroupRuleStatus }> = ({ status }) => {
  const badge = ruleStatusBadge(status);
  return (
    <Badge variant={badge.variant} title={badge.title}>
      {badge.text}
    </Badge>
  );
};

/** One label/value row: chips, "None", or a withheld mark. */
function ImpactRow<T extends { readonly id: string }>({
  label,
  list,
  render,
}: {
  label: React.ReactNode;
  list: ImpactList<T>;
  render: (item: T) => React.ReactNode;
}) {
  return (
    <div className="contents">
      <dt className="text-xs text-neutral-600">{label}</dt>
      <dd className="min-w-0">
        {list.state === 'withheld' ? (
          <WithheldMark word={WITHHELD_WORD.stated} reason={IMPACT_WITHHELD_TEXT[list.reason]} />
        ) : list.items.length === 0 ? (
          <span className="text-xs text-neutral-600">{IMPACT_NONE}</span>
        ) : (
          <ul className="flex flex-wrap gap-x-(--sp-inline) gap-y-1">
            {list.items.map((item) => (
              <li key={item.id} className="min-w-0 max-w-full">
                {render(item)}
              </li>
            ))}
          </ul>
        )}
      </dd>
    </div>
  );
}

/** The snapshot's age, or its withheld mark. */
const SnapshotAge: React.FC<{ at: number | null }> = ({ at }) => {
  const age = at === null ? null : getRelativeTime(new Date(at).toISOString());
  return age === null ? (
    <WithheldMark word={WITHHELD_WORD.noSnapshot} reason={SNAPSHOT_NEVER_TEXT} />
  ) : (
    <ReasonMark reason={snapshotReadText(age)} tone="plain" glyph={false}>
      <span className="inline-flex items-center gap-1 text-xs text-neutral-600">
        <Icon type="clock" size="xs" className="shrink-0" />
        <span className="sr-only">{SNAPSHOT_WORD} </span>
        {age}
      </span>
    </ReasonMark>
  );
};

/** The card header's right slot: the snapshot's age on the title's line, then the apps read. */
const HeaderActions: React.FC<{
  at: number | null;
  appsRead?: AppsReadView;
  onReadApps?: () => void;
}> = ({ at, appsRead, onReadApps }) => {
  const reads = Boolean(onReadApps) && (appsRead?.kind === 'offer' || appsRead?.kind === 'running');
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
      {/* Alone, a 24px mark on the 16px title line: the negative margin centres it there. */}
      <span className={reads ? 'flex' : '-my-1 flex'}>
        <SnapshotAge at={at} />
      </span>
      {appsRead && onReadApps && appsRead.kind === 'offer' && (
        <Button
          size="sm"
          className="min-w-24"
          onClick={onReadApps}
          sublabel={costPhrase(appsRead.quote)}
          title={costSentence(appsRead.quote)}
        >
          {appsRead.retry ? ASSIGNED_APPS_TEXT.retry : ASSIGNED_APPS_TEXT.offer}
        </Button>
      )}
      {appsRead && onReadApps && appsRead.kind === 'running' && (
        <Button size="sm" className="min-w-24" loading sublabel="Reading" onClick={onReadApps}>
          {ASSIGNED_APPS_TEXT.offer}
        </Button>
      )}
    </div>
  );
};

/**
 * The target-groups card.
 *
 * @returns `null` when the rule has no target group.
 */
const PreviewImpact: React.FC<PreviewImpactProps> = ({
  impact,
  resolveGroupName,
  appsRead,
  onReadApps,
}) => {
  if (impact.groups.length === 0) return null;
  return (
    <DetailSection
      title={IMPACT_TITLE}
      actions={<HeaderActions at={impact.snapshotAt} appsRead={appsRead} onReadApps={onReadApps} />}
    >
      <ul className="space-y-3">
        {impact.groups.map((group) => (
          <li key={group.groupId} className="space-y-1">
            <EntityLink
              type="group"
              size="md"
              id={group.groupId}
              name={resolveGroupName?.(group.groupId)}
            />
            <div className="@container">
              <dl className="grid grid-cols-1 items-baseline gap-x-(--sp-field) gap-y-1 @xs:grid-cols-[max-content_minmax(0,1fr)]">
                {group.assignedApps ? (
                  <ImpactRow
                    label={ASSIGNED_APPS_TEXT.label}
                    list={{ state: 'known', items: group.assignedApps }}
                    render={(app) => <EntityLink type="app" id={app.id} name={app.name} />}
                  />
                ) : (
                  <ImpactRow
                    label={ASSIGNED_APPS_TEXT.pushLabel}
                    list={group.pushApps}
                    render={(app) => <EntityLink type="app" id={app.id} name={app.name} />}
                  />
                )}
                <ImpactRow
                  label={
                    <ReasonMark reason={ONE_HOP_TEXT} tone="plain">
                      {ASSIGNED_APPS_TEXT.rulesLabel}
                    </ReasonMark>
                  }
                  list={group.otherRules}
                  render={(rule) => (
                    <span className="inline-flex max-w-full flex-wrap items-center gap-x-(--sp-inline) gap-y-1">
                      <EntityLink type="rule" id={rule.id} name={rule.name} />
                      {rule.status !== 'ACTIVE' && <RuleStatusMark status={rule.status} />}
                    </span>
                  )}
                />
              </dl>
            </div>
          </li>
        ))}
      </ul>
    </DetailSection>
  );
};

export default PreviewImpact;
