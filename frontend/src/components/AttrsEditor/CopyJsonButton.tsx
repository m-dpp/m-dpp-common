import { useEffect, useRef, useState } from "react";
import { attrs } from "../../i18n/bundles/attrs";
import { useT } from "../../i18n/translate";
import type { JsonObject } from "./model";
import s from "./AttrsEditor.module.css";

/** Copies the attributes as pretty-printed JSON — the export half of Import JSON, so a
 *  bag can be carried from one product to another, or into a batch edit, through the
 *  clipboard. Falls back to a hidden textarea where the async clipboard is unavailable
 *  (plain-http pilot deployments are not a secure context).
 *
 *  Exported so a host that shows one bag in several pieces (own and inherited, say) can
 *  turn the per-view buttons off (`allowCopy={false}`) and offer ONE that copies the whole. */
export function CopyJsonButton({ getJson, className, label, title }: { getJson: () => JsonObject; className?: string; label?: string; title?: string }) {
  const t = useT(attrs);
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  async function copy() {
    const text = JSON.stringify(getJson(), null, 2);
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      document.body.removeChild(ta);
    }
    setState(ok ? "copied" : "failed");
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 1600);
  }

  return (
    <button type="button" className={[s.adderBtn, className ?? ""].join(" ")} onClick={copy} title={title ?? t("copyJsonTitle")}>
      {state === "copied" ? t("copied") : state === "failed" ? t("copyFailed") : label ?? t("copyJson")}
    </button>
  );
}
