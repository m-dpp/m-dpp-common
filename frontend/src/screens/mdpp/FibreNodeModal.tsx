import { useState } from "react";
import { Button } from "../../design/Button";
import { Field, LabelledInput, LabelledSelect } from "../../design/Field";
import { Modal } from "../../design/Modal";
import { Notice } from "../../design/Notice";
import { Toggle } from "../../design/Toggle";
import { errorMessage } from "../../hooks/useAsync";
import { common } from "../../i18n/bundles/common";
import { fibres } from "../../i18n/bundles/fibres";
import { useT } from "../../i18n/translate";
import { useMdpp } from "../../mdpp/context";
import type { FibreNode } from "../../mdpp/types";
import s from "./mdpp.module.css";
import { TOLERANCE_KEY } from "./fibreTree";

// ── create ───────────────────────────────────────────────────────────────

export function NodeModal({
  all,
  parentId,
  onClose,
  onSaved,
}: {
  all: FibreNode[];
  parentId: string | null;
  onClose: () => void;
  onSaved: (created: FibreNode) => void | Promise<void>;
}) {
  const t = useT(fibres);
  const tc = useT(common);
  const mdpp = useMdpp();
  const [label, setLabel] = useState("");
  const [parent, setParent] = useState(parentId ?? "");
  const [legal, setLegal] = useState(false);
  const [tolerance, setTolerance] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const attrs: Record<string, unknown> = {};
      const tol = Number.parseFloat(tolerance);
      if (tolerance !== "" && Number.isFinite(tol)) attrs[TOLERANCE_KEY] = tol;
      const created = await mdpp.createFibreNode({
        label: label.trim(),
        parent_id: parent || null,
        legal_name: legal,
        legal_ref: legal ? "Reg. (EU) No 1007/2011, Annex I" : null,
        attrs,
      });
      await onSaved(created);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={t("addFibreTitle")}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
          <Button onClick={save} disabled={busy || !label.trim()}>{busy ? t("adding") : t("addFibre")}</Button>
        </>
      }
    >
      <div className={s.detailGrid}>
        <LabelledInput
          label={t("label")}
          placeholder="Rambouillet"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          hint={t("labelHint")}
        />
        <LabelledSelect label={t("parent")} value={parent} onChange={(e) => setParent(e.target.value)}>
          <option value="">{t("rootFibre")}</option>
          {all
            .filter((n) => !n.removed_at)
            .sort((a, b) => a.label.localeCompare(b.label))
            .map((n) => (
              <option key={n.id} value={n.id}>{n.label}</option>
            ))}
        </LabelledSelect>
        <Field label={t("legalFibreName")} hint={t("legalFibreNameCreateHint")}>
          <Toggle checked={legal} onChange={setLegal} label={legal ? tc("yes") : tc("no")} />
        </Field>
        <LabelledInput
          label={t("toleranceField")}
          type="number"
          min={0}
          step="0.1"
          placeholder={t("tolerancePlaceholder")}
          value={tolerance}
          onChange={(e) => setTolerance(e.target.value)}
          hint={t("toleranceHint")}
        />
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Modal>
  );
}

