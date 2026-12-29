/**
 * @module guide/chapters/flows
 * @description The Flows chapter: finding an Okta Workflows flow, by name or by what its steps hold.
 *
 * @remarks
 * - The show runs three poses: every flow with its folder, a search by name, and a group id found
 *   inside two flows' steps. Two reader scenes follow, the first with a live search field.
 * - Every row is the panel's own `FlowRow`, fed fixtures under the frame rule.
 *
 * @see docs/guide.md
 */
import React, { useState } from 'react';
import ChapterPage, { type ShowSpec } from '../shell/ChapterPage';
import Scene from '../shell/Scene';
import { Marker } from '../shell/Callout';
import Assemble from '../show/Assemble';
import { EmptyState, Input, ListCountRow } from '../../sidepanel/components/shared';
import Icon from '../../sidepanel/components/shared/Icon';
import FlowRow from '../../sidepanel/components/flows/FlowRow';
import type { FlowListRow } from '../../sidepanel/flows/flowModel';
import { GROUP_ID, flows, flowsMatching, holdsGroup } from './flows/fixtures';
import { HotLine, HotTarget } from './policies/hot';
import { useHotSpot } from './policies/useHotSpot';

const noop = () => {};
const STACK = 'space-y-(--sp-rung)';

const SearchField: React.FC<{ value: string; onChange: (value: string) => void }> = ({
  value,
  onChange,
}) => (
  <div className="mb-(--sp-rung)">
    <Input
      type="search"
      value={value}
      onChange={onChange}
      placeholder="Search flows"
      size="lg"
      icon={<Icon type="search" size="md" />}
    />
  </div>
);

/** One pose of the show: the field, the count and the rows it leaves. */
const Pose: React.FC<{ query: string; rows: FlowListRow[] }> = ({ query, rows }) => (
  <div>
    <SearchField value={query} onChange={noop} />
    <ListCountRow shown={rows.length} of={flows.length} />
    <Assemble className={STACK}>
      {rows.map((row) => (
        <FlowRow key={row.flow.id} row={row} onOpen={noop} />
      ))}
    </Assemble>
  </div>
);

const SHOW: ShowSpec = {
  stageLabel: 'Flows',
  minHeight: 560,
  beats: [
    { caption: 'Every flow Workflows shows you, each with the folder it lives in.', hold: 4 },
    { caption: 'Type a word and one box searches every folder at once.', hold: 4 },
    {
      caption:
        'Paste a group id: each flow that holds it, and the step it is in, with the id marked.',
    },
  ],
  render: (beat) =>
    beat === 0 ? (
      <Pose key="all" query="" rows={flows} />
    ) : beat === 1 ? (
      <Pose key="name" query="welcome" rows={flowsMatching('welcome')} />
    ) : (
      <Pose key="steps" query={GROUP_ID} rows={holdsGroup} />
    ),
};

const FlowsChapter: React.FC = () => {
  const [query, setQuery] = useState('');
  const found = flowsMatching(query);
  const list = useHotSpot();
  const steps = useHotSpot();

  return (
    <ChapterPage id="flows" show={SHOW}>
      <Scene
        title="Flow List"
        intro="Okta Workflows keeps flows in folders inside folders. The Flows tab lists them all in one place, so you can find one without knowing where it was put. It reads through a Workflows tab for the same org, open in the same window, and it never changes a flow. Press Load Flows once, then search. The field below works: try a folder, or the name of a card."
        legend={[
          {
            text: (
              <HotLine scene="list" n={1} {...list}>
                The search matches a flow&apos;s name, its description, its folders and the cards it
                uses. The filter beside it, in the panel, narrows by on or off, type, folder and as
                many apps as you like.
              </HotLine>
            ),
          },
          {
            text: (
              <HotLine scene="list" n={2} {...list}>
                Each row says whether the flow is on, the full path to its folder, and its cards
                from A to Z. That is not the order they run in: a click on the row opens the
                flow&apos;s page for that.
              </HotLine>
            ),
          },
        ]}
        outro="If a folder does not load, the tab says how many did not and offers to try again. It says nothing matched only when it has the whole list."
        minHeight={560}
      >
        <div>
          <Marker n={1}>
            <HotTarget scene="list" n={1} {...list}>
              <SearchField value={query} onChange={setQuery} />
            </HotTarget>
          </Marker>
          <ListCountRow shown={found.length} of={flows.length} />
          {found.length === 0 ? (
            <EmptyState icon="search" title="No matching flows" />
          ) : (
            <Marker n={2}>
              <HotTarget scene="list" n={2} {...list}>
                <div className={STACK}>
                  {found.map((row) => (
                    <FlowRow key={row.flow.id} row={row} onOpen={noop} />
                  ))}
                </div>
              </HotTarget>
            </Marker>
          )}
        </div>
      </Scene>

      <Scene
        title="Inside Steps"
        intro="The list knows which cards a flow uses, not what is typed into them. While you have a search, the tab offers Read flows, with the number of requests it takes, and then searches the steps of every flow that is on. Steps are kept until you quit Chrome. Names and group mentions stay until you press Clear saved flows."
        legend={[
          {
            text: (
              <HotLine scene="steps" n={1} {...steps}>
                These two flows hold the id of one group. The row names the step by its number and
                marks the id where it is typed. A flow with more than three matches shows the first
                three, then a button for the rest.
              </HotLine>
            ),
          },
        ]}
        outro="Table names, and values a flow chooses while it runs, are not searched. Neither are request contents and keys, which stay in the Workflows page. A flow that looks a group up by name does not hold its id, but the group's own page looks for both."
      >
        <Marker n={1}>
          <HotTarget scene="steps" n={1} {...steps}>
            <div className={STACK}>
              {holdsGroup.map((row) => (
                <FlowRow key={row.flow.id} row={row} onOpen={noop} />
              ))}
            </div>
          </HotTarget>
        </Marker>
      </Scene>
    </ChapterPage>
  );
};

export default FlowsChapter;
