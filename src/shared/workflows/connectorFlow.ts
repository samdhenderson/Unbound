/**
 * @module shared/workflows/connectorFlow
 * @description What kind of custom connector flow a listed flow is, by the console's own names.
 */

/** The type of a connector flow that other flows in its project call. */
export const CONNECTOR_HELPER = 'Helper';

const TYPES: Readonly<Record<string, string>> = {
  connector_action: 'Action',
  connector_authping: 'Authping',
  connector_child_flo: CONNECTOR_HELPER,
  connector_polling_monitor_action: 'Polling Monitor',
  connector_revoke: 'Revoke',
  connector_webhook_action: 'Webhook Event',
};

/** The type, `Connector` for one not in the list above, or `null` for any other flow. */
export function connectorFlowType(channel: string | null, method: string | null): string | null {
  if (channel !== 'control' || !method?.startsWith('connector_')) return null;
  return TYPES[method] ?? 'Connector';
}
