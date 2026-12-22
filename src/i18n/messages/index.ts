import type { Messages } from "~/i18n";
import type { Locale } from "../config";
import de from "./de";
import en from "./en";

// Each file checks for itself that the keys match (`Translation`).
export const MESSAGES = { de, en } as unknown as Record<Locale, Messages>;
