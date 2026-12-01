import { useEffect, useRef } from "react";
import { usePrincipalOptional } from "../api/principal";
import { useIdentityOptional } from "../identity/context";
import { SegmentedControl } from "../design/SegmentedControl";
import { common } from "./bundles/common";
import { LANGUAGES, type Lang, isLang, langStore } from "./store";
import { useT } from "./translate";

/**
 * EN | NL, for the toolbar (and the way-in page).
 *
 * Choosing takes effect at once. When someone is signed in the choice is also
 * saved with them at m-dpp-identity — and the saved choice is applied when they
 * sign in, so the language follows the person rather than the browser.
 */
export function LanguageSwitch() {
  const t = useT(common);
  const identity = useIdentityOptional();
  const principal = usePrincipalOptional()?.principal ?? null;
  const subjectId = principal?.subject?.id ?? null;
  const saved = principal?.subject?.language ?? null;

  // The person's saved language wins over this browser's, once per sign-in:
  // after that, what they pick here is the newer fact.
  const applied = useRef<string | null>(null);
  useEffect(() => {
    if (!subjectId || applied.current === subjectId) return;
    applied.current = subjectId;
    if (isLang(saved)) langStore.set(saved);
  }, [subjectId, saved]);

  function choose(lang: Lang) {
    langStore.set(lang);
    // best effort: a language that could not be saved is still the one shown
    if (subjectId && identity) void identity.setMyLanguage(lang).catch(() => undefined);
  }

  return (
    <SegmentedControl
      size="sm"
      aria-label={t("language")}
      value={t.lang}
      onChange={choose}
      options={LANGUAGES.map((l) => ({ value: l.code, label: <span title={l.label}>{l.short}</span> }))}
    />
  );
}
