/**
 * @module sidepanel/components/flows/useFlowsLayout
 * @description Whether the Flows list shows folders or every flow, kept for the next time the
 * panel opens. The one thing about Flows that is stored; it holds no org data.
 *
 * @see docs/security.md
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FlowsLayout } from '../../flows/flowModel';

const LAYOUT_KEY = 'okta_unbound_flows_layout';

/** The layout in use, `folders` until a stored choice arrives, and its setter. */
export function useFlowsLayout(): [FlowsLayout, (layout: FlowsLayout) => void] {
  const [layout, setLayout] = useState<FlowsLayout>('folders');
  // A choice made before the stored one arrives wins.
  const chosen = useRef(false);

  useEffect(() => {
    chrome.storage.local.get([LAYOUT_KEY], (stored) => {
      if (!chosen.current && stored?.[LAYOUT_KEY] === 'all') setLayout('all');
    });
  }, []);

  const choose = useCallback((next: FlowsLayout) => {
    chosen.current = true;
    setLayout(next);
    void chrome.storage.local.set({ [LAYOUT_KEY]: next });
  }, []);
  return [layout, choose];
}
