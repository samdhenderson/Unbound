/**
 * @module sidepanel/components/flows/FlowsReadPrompt
 * @description Says flows are not read, beside the button that reads them and what it costs.
 *
 * @see docs/claims.md
 */
import React from 'react';
import { Button } from '../shared';
import WithheldMark from '../rules/builder/preview/WithheldMark';

/** Props for {@link FlowsReadPrompt}. */
export interface FlowsReadPromptProps {
  /** How many requests the press sends. */
  requests: number;
  /** The folders are read first, which the count does not include. */
  plusFolders?: boolean;
  onRead: () => void;
  /** Defaults to `Read flows`. */
  label?: string;
}

const FlowsReadPrompt: React.FC<FlowsReadPromptProps> = ({
  requests,
  plusFolders = false,
  onRead,
  label = 'Read flows',
}) => (
  <div className="flex items-center justify-between gap-3">
    <WithheldMark word="Not read" />
    <Button
      size="sm"
      variant="secondary"
      sublabel={`${requests.toLocaleString()} ${requests === 1 ? 'request' : 'requests'}${
        plusFolders ? ', plus folders' : ''
      }`}
      onClick={onRead}
    >
      {label}
    </Button>
  </div>
);

export default FlowsReadPrompt;
