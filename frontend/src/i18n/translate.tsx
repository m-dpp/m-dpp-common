import { Fragment, ReactNode, useMemo, useSyncExternalStore } from "react";
import { type Lang, langStore, localeOf } from "./store";

/**
 * Text bundles, and the one function that reads them.
 *
 * A **bundle** is one file's worth of interface text in every language:
 *
 *     export const members = bundle({
 *       en: { title: "Members of {org}", empty: "No members yet" },
 *       nl: { title: "Leden van {org}",  empty: "Nog geen leden" },
 *     });
 *
 * `bundle` makes TypeScript insist that Dutch has exactly the keys English has,
 * so a string added in one language and forgotten in the other is a build
 * error rather than an English sentence in a Dutch screen.
 *
 * A component reads it with `const t = useT(members)` and `t("title", { org })`.
 * `{name}` is replaced by the value given. For a count, give both forms as
 * `key_one` / `key_other` and call `t.n("key", count)`. For a sentence with
 * emphasis inside it, mark it in the text — `"Choose <b>Request access</b>"` —
 * and render with `t.rich("key")`: translators move the emphasis with the
 * words, which a sentence glued together from fragments would not allow.
 *
 * No library: this is all an admin interface in two languages needs, and this
 * package is consumed as source by three applications — a dependency here is a
 * dependency in each of their builds.
 */
export type Vars = Record<string, string | number | null | undefined>;

export interface Bundle<K extends string> {
  en: Record<K, string>;
  nl: Record<K, string>;
}

export function bundle<const E extends Record<string, string>>(b: { en: E; nl: Record<keyof E, string> }): Bundle<keyof E & string> {
  return b as unknown as Bundle<keyof E & string>;
}

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name] ?? "") : whole));
}

/** Outside React (an error thrown by a client, a document title). */
export function translate<K extends string>(b: Bundle<K>, key: K, vars?: Vars, lang: Lang = langStore.get()): string {
  return fill(b[lang][key] ?? b.en[key] ?? key, vars);
}

const TAGS: Record<string, (children: ReactNode, key: number) => ReactNode> = {
  b: (c, k) => <strong key={k}>{c}</strong>,
  i: (c, k) => <em key={k}>{c}</em>,
  code: (c, k) => <code key={k}>{c}</code>,
};

/** `"a <b>bold</b> word"` → React nodes. Only <b>, <i> and <code>; anything else is text. */
function rich(text: string): ReactNode {
  const out: ReactNode[] = [];
  const re = /<(b|i|code)>(.*?)<\/\1>/gs;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(<Fragment key={k++}>{text.slice(last, m.index)}</Fragment>);
    out.push(TAGS[m[1]](m[2], k++));
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(<Fragment key={k++}>{text.slice(last)}</Fragment>);
  return out;
}

export interface T<K extends string> {
  (key: K, vars?: Vars): string;
  /** Singular or plural: looks up `${key}_one` / `${key}_other`, `{count}` filled in. */
  n(key: string, count: number, vars?: Vars): string;
  /** The text with its <b>/<i>/<code> marks rendered. */
  rich(key: K, vars?: Vars): ReactNode;
  lang: Lang;
  /** For `toLocaleString` and friends. */
  locale: string;
}

export function useLang(): Lang {
  return useSyncExternalStore(langStore.subscribe, langStore.get, langStore.get);
}

export function useT<K extends string>(b: Bundle<K>): T<K> {
  const lang = useLang();
  return useMemo(() => {
    const t = ((key: K, vars?: Vars) => translate(b, key, vars, lang)) as T<K>;
    t.n = (key, count, vars) => translate(b, `${key}_${count === 1 ? "one" : "other"}` as K, { count, ...vars }, lang);
    t.rich = (key, vars) => rich(translate(b, key, vars, lang));
    t.lang = lang;
    t.locale = localeOf(lang);
    return t;
  }, [b, lang]);
}
