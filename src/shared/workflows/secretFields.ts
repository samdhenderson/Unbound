/**
 * @module shared/workflows/secretFields
 * @description Which typed text stays in the Workflows page. Workflows does not mark secrets, so
 * this goes by where a field sits, what it is called and the shape of what it holds.
 *
 * @remarks A secret typed as plain text into a field with an ordinary name is not caught.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import type { RawField } from '../schemas/workflows';

/** Cards that send a request someone wrote, whose address, headers and body can hold a key. */
const REQUEST_CARD =
  /^root:channels:http:(httpfunctions:.*|[^:]+:[^:]+:(httprequest|custom_?api_?action)[^:]*)$/i;
const REQUEST_GROUP = /^(request|credentials?)$/i;
const KEY_CARD = /^root:kernel:(crypto|jwt):/;
const KEY_FIELD = /key|pass|secret|salt|^iv$/i;

const SECRET_NAME =
  /pass(word|phrase|code)|\bpwd\b|secret|token|api[\s_-]*key|authori[sz]ation|credential|(private|signing|encryption|shared|access)[\s_-]*key|\bbearer\b/i;

/** An authorization header, a signed token or a private key, wherever it was typed. */
const SECRET_VALUE =
  /\bSSWS\s+\S{8}|\b(Bearer|Basic)\s+(?=\S*[\d=])\S{8}|\beyJ[\w-]{8,}\.[\w-]{8,}|-----BEGIN [A-Z ]*PRIVATE KEY/;

/** `"name": "value"` inside text that was typed as JSON. */
const JSON_PAIR = /"([^"\\]{1,80})"\s*:\s*"(?!\s*\{\{|")/g;

/** A value set into text by name, which holds nothing typed. */
const SLOT = /\{\{\{?[^{}]*\}?\}\}/g;

function textHoldsSecret(text: string): boolean {
  if (SECRET_VALUE.test(text.replace(SLOT, ' '))) return true;
  return [...text.matchAll(JSON_PAIR)].some(([, name]) => SECRET_NAME.test(name));
}

/** Whether a list or a set of pairs has a secret's name, or a secret's shape, anywhere in it. */
function holdsSecret(data: unknown): boolean {
  const waiting: unknown[] = [data];
  while (waiting.length > 0) {
    const next = waiting.pop();
    if (typeof next === 'string' && textHoldsSecret(next)) return true;
    if (typeof next !== 'object' || next === null) continue;
    if (Array.isArray(next)) {
      for (const each of next) waiting.push(each);
      continue;
    }
    for (const [name, held] of Object.entries(next)) {
      if (SECRET_NAME.test(name)) return true;
      // Pairs are also held as rows, `{ key: 'Authorization', value: … }`.
      if (/^(key|name)$/i.test(name) && typeof held === 'string' && SECRET_NAME.test(held)) {
        return true;
      }
      waiting.push(held);
    }
  }
  return false;
}

/**
 * Whether a field's typed text is kept back. `names` is false for a row whose name is itself the
 * data, as a Lookup's is.
 */
export function isSecretField(address: string, field: RawField, names = true): boolean {
  const data = field.value?.data;
  // A number or a true or false says nothing on its own.
  if (typeof data !== 'string' && (typeof data !== 'object' || data === null)) return false;
  const called = [field.key, field.metadata?.displayname ?? ''];
  if (REQUEST_CARD.test(address) || REQUEST_GROUP.test(field.group ?? '')) return true;
  if (KEY_CARD.test(address) && called.some((name) => KEY_FIELD.test(name))) return true;
  if (names && called.some((name) => SECRET_NAME.test(name))) return true;
  return holdsSecret(data);
}
