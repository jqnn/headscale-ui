import type { I18n } from "~/i18n";
import { OPTION, type Option } from "./catalog";

/** Label and help for a setting in the user's language. */
export function optionText(option: Option, { lookup }: I18n) {
  const text = (part: string) => lookup(`options.${option.key}.${part}`);
  return {
    label: text("label") ?? option.key,
    help: text("help") ?? undefined,
    placeholder: option.placeholder ?? text("placeholder") ?? undefined,
    /** Name of a select option. */
    value: (value: string) => text(`values.${value}`) ?? value,
  };
}

/** Label for a key, even if the catalog does not know it. */
export const labelOf = (key: string, i18n: I18n) =>
  OPTION[key] ? optionText(OPTION[key], i18n).label : key;
