import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { attrs } from "../../i18n/bundles/attrs";
import { useT } from "../../i18n/translate";
import { CopyJsonButton } from "./CopyJsonButton";
import { Adders, EditCtx, EditRow } from "./EditRows";
import { ImportModal, ImportMode } from "./ImportModal";
import { PendingType, TypeChangeModal } from "./TypeChangeModal";
import {
  AttrNode,
  ComplexType,
  JsonObject,
  JsonValue,
  LEAF_TYPES,
  LeafType,
  NodeType,
  addChild,
  changeType,
  countDescendants,
  duplicateKeys,
  fromJson,
  fromJsonValue,
  hasChildren,
  isComplex,
  mergeImported,
  newComplex,
  newLeaf,
  removeNode,
  stableStringify,
  toJson,
  updateNode,
} from "./model";
import type { AttrsEditorProps } from "./types";
import { ViewTree } from "./ViewRows";
import s from "./AttrsEditor.module.css";

// The editor is in parts: `model.ts` (the tree and its JSON, no React), `values.tsx` (an image,
// a link), `ViewRows.tsx`, `EditRows.tsx`, `ImportModal.tsx`, `TypeChangeModal.tsx`, `CopyJsonButton.tsx`. This file
// holds the tree's state and decides what a change means.

export function AttrsEditor({
  value,
  onChange,
  mode = "view",
  readOnlyKeys,
  hiddenKeys,
  provenance,
  emptyText,
  compact,
  collapsedByDefault,
  allowImport = true,
  allowCopy = true,
  fixedKeys = false,
  languages,
  namedLanguages,
  labels,
}: AttrsEditorProps) {
  const t = useT(attrs);
  // the languages a new text per language is asked in: the context's, else the reader's own
  const namedKey = (namedLanguages ?? languages ?? []).join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const named = useMemo(() => namedLanguages ?? languages ?? [], [namedKey]);
  const offered = languages?.length ? languages : [t.lang];
  const empty = emptyText ?? t("empty");
  const hidden = useMemo(() => new Set(hiddenKeys ?? []), [hiddenKeys]);
  const readOnly = useMemo(() => new Set(readOnlyKeys ?? []), [readOnlyKeys]);

  const visibleValue = useMemo(() => {
    const src = (value ?? {}) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(src).filter(([k]) => !hidden.has(k)));
  }, [value, hidden]);
  const hiddenValue = useMemo(() => {
    const src = (value ?? {}) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(src).filter(([k]) => hidden.has(k))) as JsonObject;
  }, [value, hidden]);

  // ---- edit state: derived from `value`, re-derived only when the host sends
  // something we did not just emit (so echoing onChange back does not reset rows).
  const [nodes, setNodes] = useState<AttrNode[]>(() => fromJson(visibleValue, named));
  const lastEmitted = useRef<string | null>(null);
  // What the rows were last derived from. A host that shows one bag through several editors
  // (each hiding the others' keys) sends every editor a new `value` on every keystroke in
  // any of them; an editor whose own visible part did not change must keep its rows — and
  // with them which objects are folded — instead of rebuilding them.
  const lastSeen = useRef<string | null>(null);
  useEffect(() => {
    // (the named languages are part of what the rows are derived from)
    const incoming = `${stableStringify(visibleValue)}|${namedKey}`;
    if (incoming === lastEmitted.current) return;
    if (lastSeen.current !== null && incoming === lastSeen.current) return;
    lastSeen.current = incoming;
    lastEmitted.current = null;
    setNodes(fromJson(visibleValue, named).map((n) => (collapsedByDefault && isComplex(n.type) ? { ...n, collapsed: true } : n)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleValue, collapsedByDefault, namedKey]);

  const emit = useCallback(
    (next: AttrNode[]) => {
      setNodes(next);
      if (!onChange) return;
      // A row named like a HIDDEN key is not this editor's to write: the hidden value passes
      // through, and the row is marked as a duplicate name (see `dup` below) so the person
      // sees why it does not count. `hiddenValue` last, so it wins either way.
      const out: JsonObject = { ...toJson(next), ...hiddenValue };
      // A row the person cannot edit is never re-serialised: it goes back exactly as it came.
      // Reading a value into the tree and writing it out again is not always the identity (a
      // quantity with an empty unit collapses to a bare number), and a "change" to a read-only
      // key would have the server refuse the whole save over an attribute nobody touched.
      for (const k of readOnly) if (k in out && k in visibleValue) out[k] = visibleValue[k] as JsonValue;
      lastEmitted.current = `${stableStringify(Object.fromEntries(Object.entries(out).filter(([k]) => !hidden.has(k))))}|${namedKey}`;
      lastSeen.current = lastEmitted.current;
      onChange(out);
    },
    [onChange, hiddenValue, hidden, readOnly, visibleValue, namedKey],
  );

  const [pendingType, setPendingType] = useState<PendingType | null>(null);
  const [importing, setImporting] = useState(false);
  // view mode: the default fold for every object and list, bumped to re-apply it
  const [fold, setFold] = useState({ collapsed: !!collapsedByDefault, epoch: 0 });

  const ctx: EditCtx = useMemo(
    () => ({
      onKey: (id, key) => emit(updateNode(nodes, id, (n) => ({ ...n, key }))),
      onType: (id, to) => {
        const target = nodes && findInTree(nodes, id);
        if (target && hasChildren(target) && !isComplex(to)) {
          setPendingType({ id, to, count: countDescendants(target) });
          return;
        }
        // a text per language that becomes one value keeps one text at most: ask first
        const filled = target?.type === "texts" ? (target.texts ?? []).filter((x) => x.text.trim()).length : 0;
        if (target?.type === "texts" && to !== "object" && filled > 1) {
          setPendingType({ id, to, count: filled });
          return;
        }
        // to a text per language: asked in the context's languages; back to one text: the reader's is kept
        emit(updateNode(nodes, id, (n) => changeType(n, to, to === "texts" ? offered : [t.lang])));
      },
      onValue: (id, v) => emit(updateNode(nodes, id, (n) => ({ ...n, value: v }))),
      onUnit: (id, unit) => emit(updateNode(nodes, id, (n) => ({ ...n, unit }))),
      onTexts: (id, texts) => emit(updateNode(nodes, id, (n) => ({ ...n, texts, raw: undefined }))),
      named,
      onRemove: (id) => emit(removeNode(nodes, id)),
      onToggle: (id) => setNodes(updateNode(nodes, id, (n) => ({ ...n, collapsed: !n.collapsed }))),
      onAdd: (parentId, kind) => {
        const child = isComplex(kind) ? newComplex(kind as ComplexType) : newLeaf(kind as LeafType);
        emit(addChild(nodes, parentId, child));
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nodes, emit, offered.join(","), namedKey, t.lang],
  );

  // Importing never touches a read-only key: those rows are dropped from the pasted object
  // before the merge, and kept from the current tree on a replace, so the editor cannot
  // produce a patch the server would refuse anyway.
  const applyImport = (obj: Record<string, unknown>, importMode: ImportMode) => {
    // nor a hidden one: that key is somebody else's to show (another editor of the same bag,
    // or nobody's), and its stored value would silently win over the pasted one
    const allowed = Object.fromEntries(Object.entries(obj).filter(([k]) => !readOnly.has(k) && !hidden.has(k)));
    if (importMode === "replace") {
      const kept = nodes.filter((n) => readOnly.has(n.key.trim()));
      emit([...kept, ...mergeImported([], allowed, "replace", named)]);
      return;
    }
    emit(mergeImported(nodes, allowed, "merge", named));
  };

  if (mode === "view") {
    return <ViewTree value={visibleValue} named={named} provenance={provenance} labels={labels} empty={empty} compact={compact} allowCopy={allowCopy} fold={fold} onFold={(collapsed) => setFold((f) => ({ collapsed, epoch: f.epoch + 1 }))} />;
  }

  const dups = duplicateKeys(nodes);
  return (
    <div className={s.root}>
      {nodes.length === 0 && !fixedKeys && <div className={s.empty}>{empty}</div>}
      {nodes.map((n) => (
        <EditRow key={n.id} node={n} inList={false} dup={dups.has(n.key.trim()) || hidden.has(n.key.trim())} readOnly={readOnly.has(n.key)} keyLocked={fixedKeys} ctx={ctx} provenance={provenance?.[n.key]} />
      ))}
      {!fixedKeys && <Adders parentId={null} ctx={ctx} root onImport={allowImport ? () => setImporting(true) : undefined} getJson={allowCopy && nodes.length > 0 ? () => toJson(nodes) : undefined} />}
      {allowImport && !fixedKeys && <ImportModal open={importing} onClose={() => setImporting(false)} onApply={applyImport} currentKeys={[...nodes.map((n) => n.key.trim()), ...hidden]} />}
      <TypeChangeModal
        pending={pendingType}
        onKeep={() => setPendingType(null)}
        onChange={(p) => {
          emit(updateNode(nodes, p.id, (n) => changeType(n, p.to, p.to === "texts" ? offered : [t.lang])));
          setPendingType(null);
        }}
      />
    </div>
  );
}

function findInTree(nodes: AttrNode[], id: string): AttrNode | undefined {
  for (const n of nodes) {
    if (n.id === id) return n;
    const hit = findInTree(n.children, id);
    if (hit) return hit;
  }
  return undefined;
}

/** Read-only rendering — the same component fixed in `view` mode. */
export function AttrsViewer(props: Omit<AttrsEditorProps, "mode" | "onChange">) {
  return <AttrsEditor {...props} mode="view" />;
}

export { CopyJsonButton };
export type { AttrProvenance, AttrsEditorMode, AttrsEditorProps } from "./types";
export { fromJson, fromJsonValue, toJson, LEAF_TYPES };
export type { AttrNode, NodeType, LeafType, JsonObject };
