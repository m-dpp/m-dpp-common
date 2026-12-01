/**
 * The language the interface is shown in — one value for the whole page.
 *
 * English and Dutch. The choice is the PERSON's, not the installation's: it is
 * made in the toolbar, takes effect at once (every `useT` re-renders), is
 * remembered in this browser, and — once signed in — is saved with the person
 * at m-dpp-identity so it follows them to another computer.
 *
 * Before anyone has chosen, the browser's own language decides: Dutch for a
 * Dutch browser, English for everything else.
 */
export const LANGUAGES = [
  { code: "en", label: "English", short: "EN" },
  { code: "nl", label: "Nederlands", short: "NL" },
] as const;
export type Lang = (typeof LANGUAGES)[number]["code"];

const STORAGE_KEY = "mdpp.lang";
const listeners = new Set<() => void>();

export function isLang(v: unknown): v is Lang {
  return v === "en" || v === "nl";
}

function initial(): Lang {
  try {
    const stored = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    if (isLang(stored)) return stored;
  } catch {
    /* storage unavailable (private mode): fall through to the browser's language */
  }
  const browser = typeof navigator !== "undefined" ? navigator.language : "en";
  return browser.toLowerCase().startsWith("nl") ? "nl" : "en";
}

let current: Lang = initial();
if (typeof document !== "undefined") document.documentElement.lang = current;

export const langStore = {
  get: (): Lang => current,
  set(lang: Lang): void {
    if (lang === current) return;
    current = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* not remembered, still applied */
    }
    if (typeof document !== "undefined") document.documentElement.lang = lang;
    listeners.forEach((l) => l());
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

/** The BCP 47 tag for dates and numbers in the current language. */
export function localeOf(lang: Lang): string {
  return lang === "nl" ? "nl-NL" : "en-GB";
}
