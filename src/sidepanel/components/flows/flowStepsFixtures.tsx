/**
 * @module sidepanel/components/flows/flowStepsFixtures
 * @description The scope a step card's stories render in: the "New starter access" flow, with its
 * groups named.
 */
import type { Decorator } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { makeCatalog, makeFlow } from '../../../test/factories/flows';
import { NavigationProvider } from '../../contexts/NavigationContext';
import {
  ASSIGN_APP_ID,
  NEW_STARTER,
  NEW_STARTER_GROUP_NAMES,
  NEW_STARTER_ID,
} from '../../flows/newStarterFixtures';
import { numberSteps } from '../../flows/numberSteps';
import { FlowStepsContext, stepsByKey, type FlowStepsScope } from './flowStepsContext';

export const NEW_STARTER_CATALOG = makeCatalog([
  makeFlow(NEW_STARTER_ID, 'New starter access'),
  makeFlow(ASSIGN_APP_ID, 'Assign one app', { helper: true }),
]);

export const NEW_STARTER_STEPS = numberSteps(NEW_STARTER);

const scope: FlowStepsScope = {
  catalog: NEW_STARTER_CATALOG,
  onOpenFlow: fn(),
  steps: stepsByKey(NEW_STARTER_STEPS),
  groupName: (id) => NEW_STARTER_GROUP_NAMES.get(id),
};

/** One numbered step of the flow. */
export function newStarterStep(key: string) {
  const found = scope.steps.get(key);
  if (!found) throw new Error(`No step ${key}`);
  return found;
}

export const inFlowSteps: Decorator = (Story) => (
  <NavigationProvider handlers={{ group: fn() }}>
    <FlowStepsContext.Provider value={scope}>
      <div className="bg-white p-3">
        <Story />
      </div>
    </FlowStepsContext.Provider>
  </NavigationProvider>
);

/** The narrowest side panel. */
export const at360: Decorator = (Story) => (
  <div style={{ width: 360 }}>
    <Story />
  </div>
);
