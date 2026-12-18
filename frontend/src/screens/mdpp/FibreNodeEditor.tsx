import { useMemo, useState } from "react";
import { AttrsEditor, AttrsViewer } from "../../components/AttrsEditor/AttrsEditor";
import { attrsPatch } from "../../components/attrsPatch";
import { Button } from "../../design/Button";
import { Card, CardBody, CardFooter, CardHeader } from "../../design/Card";
import { Chip } from "../../design/Chip";
import { Field, LabelledInput, LabelledSelect } from "../../design/Field";
import { Notice } from "../../design/Notice";
import { Toggle } from "../../design/Toggle";
import { errorMessage } from "../../hooks/useAsync";
import { common } from "../../i18n/bundles/common";
import { fibres } from "../../i18n/bundles/fibres";
import { useT } from "../../i18n/translate";
import { useMdpp } from "../../mdpp/context";
import type { FibreNode } from "../../mdpp/types";
import s from "./mdpp.module.css";
import { TOLERANCE_KEY, resolveOfficial, resolveTolerance, toleranceOf } from "./fibreTree";

// ── node editor ──────────────────────────────────────────────────────────

export function NodeEditor({
  node,
  all,
  byId,
  canWrite,
  canDelete,
  onChanged,
  onSelect,
}: {
  node: FibreNode;
  all: FibreNode[];
  byId: Map<string, FibreNode>;
  canWrite: boolean;
  canDelete: boolean;
  onChanged: () => Promise<void>;
  onSelect: (id: string) => void;
}) {
  const t = useT(fibres);
  const tc = useT(common);
  const mdpp = useMdpp();
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(node.label);
  const [parentId, setParentId] = useState(node.parent_id ?? "");
  const [legal, setLegal] = useState(node.legal_name);
  const [legalRef, setLegalRef] = useState(node.legal_ref ?? "");
  const [attrs, setAttrs] = useState<Record<string, unknown>>({ ...(node.attrs ?? {}) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const official = resolveOfficial(node, byId);
  const resolved = resolveTolerance(node, byId);
  const ownTolerance = toleranceOf(node);

  // A node may not become its own descendant, so its subtree is not a candidate.
  const descendantIds = useMemo(() => {
    const out = new Set<string>([node.id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const n of all) {
        if (n.parent_id && out.has(n.parent_id) && !out.has(n.id)) {
          out.add(n.id);
          grew = true;
        }
      }
    }
    return out;
  }, [all, node.id]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await mdpp.updateFibreNode(node.id, {
        label,
        parent_id: parentId || null,
        legal_name: legal,
        legal_ref: legalRef || null,
        attrs: attrsPatch(node.attrs ?? {}, attrs),
      });
      setEditing(false);
      await onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await mdpp.removeFibreNode(node.id);
      await onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setBusy(true);
    setError(null);
    try {
      await mdpp.restoreFibreNode(node.id);
      await onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title={node.label}
        subtitle={node.slug}
        actions={
          canWrite && !node.removed_at && !editing && (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>{tc("edit")}</Button>
          )
        }
      />
      <CardBody>
        <div className={s.detailGrid}>
          {node.removed_at && (
            <Notice tone="warn">
              {t("removedNotice")}
            </Notice>
          )}
          {error && <Notice tone="error">{error}</Notice>}

          {editing ? (
            <>
              <LabelledInput label={t("label")} value={label} onChange={(e) => setLabel(e.target.value)} />
              <LabelledSelect label={t("parent")} value={parentId} onChange={(e) => setParentId(e.target.value)}>
                <option value="">{t("rootFibre")}</option>
                {all
                  .filter((n) => !descendantIds.has(n.id) && !n.removed_at)
                  .sort((a, b) => a.label.localeCompare(b.label))
                  .map((n) => (
                    <option key={n.id} value={n.id}>{n.label}</option>
                  ))}
              </LabelledSelect>
              <Field
                label={t("legalFibreName")}
                hint={t("legalFibreNameHint")}
              >
                <Toggle checked={legal} onChange={setLegal} label={legal ? tc("yes") : tc("no")} />
              </Field>
              <LabelledInput
                label={t("legalReference")}
                placeholder="Reg. (EU) No 1007/2011, Annex I"
                value={legalRef}
                onChange={(e) => setLegalRef(e.target.value)}
              />
              <Field
                label={t("attributes")}
                hint={t("attributesHint", { key: TOLERANCE_KEY })}
              >
                <AttrsEditor value={attrs} mode="edit" onChange={setAttrs} />
              </Field>
            </>
          ) : (
            <>
              <div className={s.versionRow}>
                <span>{t("officialFibreName")}</span>
                <span>
                  {official
                    ? official.id === node.id
                      ? <Chip tone="ok" dot>{t("thisIsLegalName")}</Chip>
                      : <Chip tone="ok">{official.label}</Chip>
                    : <Chip tone="warn">{t("noneInBranch")}</Chip>}
                </span>
              </div>
              <div className={s.versionRow}>
                <span>{t("toleranceApplied")}</span>
                <span>
                  {resolved ? (
                    <span className="mdpp-row" style={{ gap: 6 }}>
                      <Chip tone="accent">{t("tolerancePp", { value: resolved.value })}</Chip>
                      {ownTolerance === null
                        ? <span className={s.sub}>{t("inheritedFrom", { fibre: resolved.from.label })}</span>
                        : <span className={s.sub}>{t("setOnThisFibre")}</span>}
                    </span>
                  ) : (
                    <Chip tone="warn">{t("noTolerance")}</Chip>
                  )}
                </span>
              </div>
              <Field label={t("attributes")}>
                <AttrsViewer value={node.attrs ?? {}} emptyText={t("noAttributes")} />
              </Field>
            </>
          )}
        </div>
      </CardBody>

      {editing ? (
        <CardFooter>
          <Button variant="ghost" onClick={() => { setEditing(false); setError(null); }}>{tc("cancel")}</Button>
          <Button onClick={save} disabled={busy || !label.trim()}>{busy ? t("saving") : tc("save")}</Button>
        </CardFooter>
      ) : (
        (canDelete || node.parent_id) && (
          <CardFooter>
            {node.parent_id && (
              <Button size="sm" variant="ghost" onClick={() => onSelect(node.parent_id!)}>
                {t("goToParent")}
              </Button>
            )}
            {canDelete && !node.removed_at && (
              <Button size="sm" variant="danger" disabled={busy} onClick={remove}>{tc("remove")}</Button>
            )}
            {canDelete && node.removed_at && (
              <Button size="sm" variant="outline" disabled={busy} onClick={restore}>{t("restore")}</Button>
            )}
          </CardFooter>
        )
      )}
    </Card>
  );
}

