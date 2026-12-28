/**
 * @module sidepanel/components/flows/FlowSteps
 * @description A flow's steps in running order, each branch and inner flow on a rail under its name. With
 * no known order it is a plain list that says so.
 *
 * @remarks
 * Typed text is never rendered: {@link stepFieldView} decides what a field may show.
 */
import React, { useId, useMemo } from 'react';
import type { FlowContent, FlowField } from '../../../shared/workflows/types';
import { useOrgEntityIndexIfMounted } from '../../contexts/OrgEntityIndexContext';
import type { NumberedStep } from '../../flows/flowModel';
import type { FlowsCatalog } from '../../flows/flowsStore';
import { numberSteps } from '../../flows/numberSteps';
import { Badge, EntityLink, Eyebrow, Fact, FactList, ListRow, TextLink } from '../shared';
import { stepFieldView, type StepFieldView } from './stepFieldView';

interface FieldContext {
  catalog: FlowsCatalog;
  onOpenFlow: (flowId: number) => void;
  /** Each step's place, by key: its number, or its name when it has none. */
  places: ReadonlyMap<string, string>;
}

const Withheld: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="italic text-neutral-600">{children}</span>
);

const GroupValue: React.FC<{ groupId: string }> = ({ groupId }) => {
  const found = useOrgEntityIndexIfMounted()?.lookup('group', groupId);
  return (
    <EntityLink
      type="group"
      id={groupId}
      name={found?.status === 'hit' ? found.entity.name : undefined}
    />
  );
};

const FieldValue: React.FC<{ view: StepFieldView } & FieldContext> = ({
  view,
  catalog,
  onOpenFlow,
  places,
}) => {
  switch (view.kind) {
    case 'step':
      return <>From {places.get(view.fromStep) ?? 'another step'}</>;
    case 'item':
      return <>From the current list item</>;
    case 'group':
      return <GroupValue groupId={view.groupId} />;
    case 'comparison':
      return <>{view.word}</>;
    case 'withheld':
      return <Withheld>{view.word}</Withheld>;
    case 'flow': {
      const flow = catalog.flows.get(view.flowId);
      if (!flow) return <Withheld>A flow in no folder that loaded</Withheld>;
      return <TextLink onClick={() => onOpenFlow(flow.id)}>{flow.name}</TextLink>;
    }
  }
};

const Fields: React.FC<{ fields: FlowField[] } & FieldContext> = ({ fields, ...context }) => {
  const shown = fields.flatMap((field) => {
    const view = stepFieldView(field);
    return view ? [{ field, view }] : [];
  });
  if (shown.length === 0) return null;
  return (
    <div className="mt-2">
      <FactList>
        {shown.map(({ field, view }) => (
          <Fact key={field.key} label={field.label || 'Field'}>
            <FieldValue view={view} {...context} />
          </Fact>
        ))}
      </FactList>
    </div>
  );
};

const NoOrder: React.FC = () => (
  <p className="mb-2 text-xs text-neutral-600">
    The links between these steps do not settle the order they run in.
  </p>
);

const NoSteps: React.FC = () => <p className="text-sm text-neutral-600">No steps.</p>;

const Branch: React.FC<{ branch: NumberedStep['branches'][number] } & FieldContext> = ({
  branch: { when, steps, unordered },
  ...context
}) => {
  const labelId = useId();
  return (
    <div className="space-y-2">
      <Eyebrow id={labelId}>{when}</Eyebrow>
      {unordered && <NoOrder />}
      <div className="border-l-2 border-neutral-200 pl-3">
        {steps.length === 0 ? (
          <NoSteps />
        ) : (
          <StepList steps={steps} labelledBy={labelId} {...context} />
        )}
      </div>
    </div>
  );
};

/** An empty Else does nothing, as if there were none. Any other empty branch is worth stating. */
const isWorthShowing = ({ when, steps }: NumberedStep['branches'][number]) =>
  when !== 'Else' || steps.length > 0;

const StepList: React.FC<{ steps: NumberedStep[]; labelledBy?: string } & FieldContext> = ({
  steps,
  labelledBy,
  ...context
}) => (
  <ul aria-labelledby={labelledBy} className="space-y-2">
    {steps.map(({ number, step, branches }) => (
      <li key={step.key} className="space-y-2">
        <ListRow density="row">
          <div className="flex items-center gap-3">
            {number !== null && (
              <Badge variant="neutral" className="shrink-0 font-mono">
                {number}
              </Badge>
            )}
            <span className="min-w-0 flex-1 break-words text-sm text-neutral-900">{step.name}</span>
            {step.app && (
              <Badge variant="neutral" className="shrink-0">
                {step.app}
              </Badge>
            )}
          </div>
          <Fields fields={step.fields} {...context} />
        </ListRow>
        {branches.filter(isWorthShowing).map((branch, at) => (
          // An If/ElseIf can hold several branches of one name, and they never move.
          <Branch key={`${branch.when}-${at}`} branch={branch} {...context} />
        ))}
      </li>
    ))}
  </ul>
);

/** Every step's place, branches included. */
function placesOf(steps: NumberedStep[], places = new Map<string, string>()): Map<string, string> {
  for (const { number, step, branches } of steps) {
    places.set(step.key, number === null ? step.name : `step ${number}`);
    for (const branch of branches) placesOf(branch.steps, places);
  }
  return places;
}

interface FlowStepsProps {
  content: FlowContent;
  catalog: FlowsCatalog;
  onOpenFlow: (flowId: number) => void;
}

const FlowSteps: React.FC<FlowStepsProps> = ({ content, catalog, onOpenFlow }) => {
  const steps = useMemo(() => numberSteps(content), [content]);
  const places = useMemo(() => placesOf(steps), [steps]);
  if (steps.length === 0) return <NoSteps />;
  return (
    <>
      {content.order === null && <NoOrder />}
      <StepList steps={steps} places={places} catalog={catalog} onOpenFlow={onOpenFlow} />
    </>
  );
};

export default FlowSteps;
