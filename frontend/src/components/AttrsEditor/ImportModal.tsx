import { useEffect, useMemo, useState } from "react";
import { Button } from "../../design/Button";
import { Textarea } from "../../design/Field";
import { Modal } from "../../design/Modal";
import { Notice } from "../../design/Notice";
import { SegmentedControl } from "../../design/SegmentedControl";
import { attrs } from "../../i18n/bundles/attrs";
import { common } from "../../i18n/bundles/common";
import { useT } from "../../i18n/translate";
import { parseImportedJson } from "./model";
import s from "./AttrsEditor.module.css";

export type ImportMode = "merge" | "replace";

/** Paste a JSON object. Types are inferred from the values exactly as they are for stored
 *  data, so a URL becomes a link, an image URL or `{"contentUrl": …}` an image link,
 *  `{value, unit}` a quantity. */
export function ImportModal({ open, onClose, onApply, currentKeys }: { open: boolean; onClose: () => void; onApply: (obj: Record<string, unknown>, mode: ImportMode) => void; currentKeys: string[] }) {
  const t = useT(attrs);
  const tc = useT(common);
  const [text, setText] = useState("");
  const [mode, setMode] = useState<ImportMode>("merge");
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setText("");
    setMode("merge");
    setErr(null);
  }, [open]);

  const preview = useMemo(() => {
    if (!text.trim()) return null;
    try {
      const obj = parseImportedJson(text);
      const keys = Object.keys(obj);
      const replaced = keys.filter((k) => currentKeys.includes(k));
      return { keys, replaced, error: null as string | null };
    } catch (e) {
      return { keys: [] as string[], replaced: [] as string[], error: (e as Error).message };
    }
  }, [text, currentKeys]);

  function apply() {
    try {
      onApply(parseImportedJson(text), mode);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={t("importTitle")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tc("cancel")}
          </Button>
          <Button variant="primary" disabled={!preview || !!preview.error} onClick={apply}>
            {mode === "replace" ? t("replaceAttributes") : t.n("mergeKeys", preview?.keys.length ?? 0)}
          </Button>
        </>
      }
    >
      <div className={s.importBox}>
        <Textarea
          className={s.importText}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'{\n  "label": "Merino scarf",\n  "care_instructions": "https://example.com/care",\n  "width": { "value": 30, "unit": "cm" }\n}'}
          spellCheck={false}
          autoFocus
          invalid={!!preview?.error}
        />
        <div className={s.importHead}>
          <SegmentedControl<ImportMode>
            size="sm"
            value={mode}
            onChange={setMode}
            options={[
              { value: "merge", label: t("modeMerge") },
              { value: "replace", label: t("modeReplace") },
            ]}
            aria-label={t("importMode")}
          />
          <span className="mdpp-muted mdpp-xs">
            {mode === "merge"
              ? t("mergeHint")
              : t("replaceHint")}
          </span>
        </div>
        {(err || preview?.error) && <Notice tone="error">{err ?? preview?.error}</Notice>}
        {preview && !preview.error && (
          <span className="mdpp-muted mdpp-xs">
            {mode === "merge" && preview.replaced.length > 0
              ? t.n("previewKeysOverwrites", preview.keys.length, { keys: preview.replaced.join(", ") })
              : t.n("previewKeys", preview.keys.length)}{" "}
            {t.rich("inferenceHint")}
          </span>
        )}
      </div>
    </Modal>
  );
}
