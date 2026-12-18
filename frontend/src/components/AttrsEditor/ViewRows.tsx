import { useState } from "react";
import { attrs } from "../../i18n/bundles/attrs";
import { useT } from "../../i18n/translate";
import { CopyJsonButton } from "./CopyJsonButton";
import { AttrNode, JsonObject, fromJson, isComplex } from "./model";
import type { AttrProvenance } from "./types";
import { ImageThumb, LinkAnchor, typeKey } from "./values";
import s from "./AttrsEditor.module.css";

function ViewValue({ node }: { node: AttrNode }) {
  const t = useT(attrs);
  if (node.type === "texts") {
    // one text: the reader's language, else the first there is — and which languages it has,
    // the one shown marked (the JSON, and "copy JSON", carry them all)
    const filled = (node.texts ?? []).filter((x) => x.text.trim());
    if (filled.length === 0) return <span className={s.nil}>—</span>;
    const shown = filled.find((x) => x.lang === t.lang) ?? filled[0];
    return (
      <span>
        <span lang={shown.lang}>{shown.text}</span>
        <span className={s.langs} title={t("textsLanguages", { languages: filled.map((x) => x.lang.toUpperCase()).join(", ") })}>
          {filled.map((x) => (
            <span key={x.lang} className={x === shown ? s.langOn : s.lang}>{x.lang.toUpperCase()}</span>
          ))}
        </span>
      </span>
    );
  }
  if (node.type === "quantity") {
    if (node.value === null || node.value === undefined) return <span className={s.nil}>—</span>;
    return (
      <span>
        <span className={s.num}>{String(node.value)}</span>
        {node.unit?.trim() && <span className={s.unit}> {node.unit.trim()}</span>}
      </span>
    );
  }
  if (node.value === null || node.value === undefined || node.value === "") return <span className={s.nil}>—</span>;
  if (node.type === "number") return <span className={s.num}>{String(node.value)}</span>;
  if (node.type === "boolean") return <span className={s.bool}>{node.value ? "true" : "false"}</span>;
  if (node.type === "image") return <ImageThumb url={String(node.value)} />;
  if (node.type === "link") return <LinkAnchor url={String(node.value)} />;
  return <span>{String(node.value)}</span>;
}

function ViewRow({ node, inList, provenance, collapsedByDefault, label }: { node: AttrNode; inList: boolean; provenance?: AttrProvenance; collapsedByDefault?: boolean; label?: string }) {
  const t = useT(attrs);
  const inherited = provenance?.inherited === true;
  // objects and lists fold; the summary ("object · 3") stays, so a folded node
  // still says what it holds. Remounted by the host's collapse/expand-all.
  const [open, setOpen] = useState(!collapsedByDefault);
  const keyEl = inList ? <span className={s.index}>[{node.key}]</span> : label && label !== node.key ? <span title={node.key}>{label}</span> : <span className={s.key}>{node.key}</span>;
  const marker = inherited ? (
    <span className={s.source} title={t("inheritedFrom", { source: provenance!.source })}>
      {provenance!.label ?? provenance!.source}
    </span>
  ) : null;

  if (isComplex(node.type)) {
    return (
      <div className={[s.vrow, s.vrowComplex, inherited ? s.inherited : ""].join(" ")}>
        <div className={s.vkey}>
          <button type="button" className={s.toggle} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? t("collapse") : t("expand")}>
            {open ? "▼" : "▶"}
          </button>
          {keyEl}
          <span className={s.typeHint}>
            {t(typeKey(node.type))} · {node.children.length}
          </span>
          {marker}
        </div>
        {open && node.children.length > 0 && (
          <div className={s.children}>
            {node.children.map((c) => (
              <ViewRow key={c.id} node={c} inList={node.type === "list"} collapsedByDefault={collapsedByDefault} />
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className={[s.vrow, inherited ? s.inherited : ""].join(" ")}>
      <div className={s.vkey}>{keyEl}</div>
      <div className={s.vval}>
        <ViewValue node={node} />
        {marker}
      </div>
    </div>
  );
}

function hasComplex(n: AttrNode): boolean {
  return isComplex(n.type) || n.children.some(hasComplex);
}

/** The read-only tree: every top-level attribute as a row, then "collapse all", "expand all"
 *  and "copy JSON" where they apply. The fold is the host editor's, so it survives a switch
 *  to edit mode and back. */
export function ViewTree({
  value,
  named,
  provenance,
  labels,
  empty,
  compact,
  allowCopy,
  fold,
  onFold,
}: {
  value: Record<string, unknown>;
  named: readonly string[];
  provenance?: Record<string, AttrProvenance>;
  labels?: Record<string, string>;
  empty: string;
  compact?: boolean;
  allowCopy: boolean;
  /** the default fold of every object and list; a new `epoch` applies it again */
  fold: { collapsed: boolean; epoch: number };
  onFold: (collapsed: boolean) => void;
}) {
  const t = useT(attrs);
  const viewNodes = fromJson(value, named);
  const foldable = viewNodes.some((n) => hasComplex(n));
  return (
    <div className={[s.root, compact ? s.compact : ""].join(" ")}>
      {viewNodes.length === 0 ? (
        <div className={s.empty}>{empty}</div>
      ) : (
        <>
          {/* collapse/expand-all works by remounting the rows with a new default:
              each row keeps its own fold state, so there is nothing to walk */}
          {viewNodes.map((n) => <ViewRow key={`${n.id}:${fold.epoch}`} node={n} inList={false} provenance={provenance?.[n.key]} collapsedByDefault={fold.collapsed} label={labels && Object.prototype.hasOwnProperty.call(labels, n.key) ? labels[n.key] : undefined} />)}
          {(allowCopy || foldable) && (
            <div className={s.viewTools}>
              {foldable && (
                <>
                  <button type="button" className={s.adderBtn} onClick={() => onFold(true)} title={t("collapseAllTitle")}>
                    {t("collapseAll")}
                  </button>
                  <button type="button" className={s.adderBtn} onClick={() => onFold(false)} title={t("expandAllTitle")}>
                    {t("expandAll")}
                  </button>
                </>
              )}
              {allowCopy && <CopyJsonButton getJson={() => value as JsonObject} />}
            </div>
          )}
        </>
      )}
    </div>
  );
}
