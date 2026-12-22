import type { Messages } from "~/i18n";
import type { Locale } from "../config";
import de from "./de";
import en from "./en";

// Dass die Schlüssel übereinstimmen, prüft jede Datei selbst (`Translation`).
export const MESSAGES = { de, en } as unknown as Record<Locale, Messages>;
