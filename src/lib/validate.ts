import type { I18n, MessageKey } from "~/i18n";

/** Rules for names, checked in the browser and again on the server. */
export const NODE_NAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
export const USER_NAME = /^[a-zA-Z][a-zA-Z0-9._@-]*$/;
/** Names of groups and tags. */
export const LABEL = /^[a-z][a-z0-9-]*$/;
/** Rough on purpose, the server has the last word. */
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** What the ntfy server allows as the name of a topic. */
export const NTFY_TOPIC = /^[-_A-Za-z0-9]{1,64}$/;
export const PASSWORD_LENGTH = 10;

/** `key` as text if the value is wrong. Empty fields are not wrong yet. */
export const problemWith = (
  value: string,
  valid: RegExp | ((value: string) => boolean),
  key: MessageKey,
  { text }: I18n,
): string | null =>
  !value || (valid instanceof RegExp ? valid.test(value) : valid(value))
    ? null
    : text(key);

export const isWebAddress = (value: string) =>
  /^https?:\/\/[^\s/]+/i.test(value) && URL.canParse(value);
export const isPassword = (value: string) => value.length >= PASSWORD_LENGTH;
