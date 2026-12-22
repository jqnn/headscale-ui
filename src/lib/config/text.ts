import type { I18n } from "~/i18n";
import { OPTION, type Option } from "./catalog";

/** Beschriftung und Hilfe zu einer Einstellung in der Sprache des Benutzers. */
export function optionText(option: Option, { lookup }: I18n) {
  const text = (part: string) => lookup(`options.${option.key}.${part}`);
  return {
    label: text("label") ?? option.key,
    help: text("help") ?? undefined,
    placeholder: option.placeholder ?? text("placeholder") ?? undefined,
    /** Name eines Auswahlwerts. */
    value: (value: string) => text(`values.${value}`) ?? value,
  };
}

/** Beschriftung zu einem Schlüssel, auch wenn der Katalog ihn nicht kennt. */
export const labelOf = (key: string, i18n: I18n) =>
  OPTION[key] ? optionText(OPTION[key], i18n).label : key;
