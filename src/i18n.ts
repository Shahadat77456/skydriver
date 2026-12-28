import en from "./locales/en.json";

const messages: Record<string, string> = en;

/** Translate a key. Optional vars replace {name} placeholders. */
export function tr(key: string, vars?: Record<string, string | number>): string {
  let text = messages[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replace(`{${name}}`, String(value));
    }
  }
  return text;
}
