import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../design/Button";
import { Input, Select, Textarea } from "../../design/Field";
import { Modal } from "../../design/Modal";
import { Notice } from "../../design/Notice";
import { SegmentedControl } from "../../design/SegmentedControl";
import { Toggle } from "../../design/Toggle";
import { attrs } from "../../i18n/bundles/attrs";
import { common } from "../../i18n/bundles/common";
import { useT } from "../../i18n/translate";
import {
  AttrNode,
  ComplexType,
  JsonObject,
  JsonValue,
  LanguageText,
  LEAF_TYPES,
  LeafType,
  NODE_TYPES,
  NodeType,
  addChild,
  changeType,
  countDescendants,
  duplicateKeys,
  fromJson,
  fromJsonValue,
  hasChildren,
  isComplex,
  isHttpUrl,
  isRenderableImageSrc,
  languageCode,
  NAMED_LANGUAGES,
  mergeImported,
  newComplex,
  newLeaf,
  parseImportedJson,
  removeNode,
  stableStringify,
  toJson,
  updateNode,
} from "./model";
import s from "./AttrsEditor.module.css";

export type AttrsEditorMode = "view" | "edit";

/** Where a (top-level) attribute value came from. Inherited values render muted with a marker. */
export interface AttrProvenance {
  /** The source identifier (e.g. the GS1 path of the product that supplied the value). */
  source: string;
  /** Short label shown in the marker (e.g. the level: "model"). Falls back to `source`. */
  label?: string;
  /** True when the value was inherited rather than set on the entity itself. */
  inherited: boolean;
}

export interface AttrsEditorProps {
  value: Record<string, unknown> | null | undefined;
  /** Edit mode only: the full (visible + hidden pass-through) object after each change. */
  onChange?: (value: JsonObject) => void;
  /** `view` (default) is the common case; the host switches to `edit` deliberately. */
  mode?: AttrsEditorMode;
  /** Top-level keys shown but not editable (RBAC: readable, not writable). Applies to their subtree. */
  readOnlyKeys?: string[];
  /** Top-level keys not rendered at all. In edit mode they pass through to `onChange` unchanged. */
  hiddenKeys?: string[];
  /** Top-level key → source. Present only when the host has provenance (e.g. resolved reads). */
  provenance?: Record<string, AttrProvenance>;
  emptyText?: string;
  compact?: boolean;
  /** Start with objects and lists folded (both modes). They unfold one at a time, or all at once. */
  collapsedByDefault?: boolean;
  /** Edit mode: offer "Import JSON" (paste an object; keys merge into the top level). Default true. */
  allowImport?: boolean;
  /** Offer "copy JSON" (the visible attributes, pretty-printed, to the clipboard). Default true. */
  allowCopy?: boolean;
  /** Edit mode: the top-level keys are GIVEN — none can be added, renamed or imported; a
   *  value, its type and what is inside an object or list stay editable, and a row can still
   *  be removed. For a host that lays the bag out itself (one editor per attribute or per
   *  section, the rest passed through `hiddenKeys`) and so decides where a key belongs. */
  fixedKeys?: boolean;
  /** The languages of the context (a template's, the default first). They are offered when
   *  a text is made a text per language, and NAME languages for reading one: `{"de": …}` is
   *  a text per language where German is named, an ordinary object elsewhere. English and
   *  Dutch are always named. */
  languages?: string[];
  /** Languages that NAME a text per language without being offered for a new one (those a
   *  template once had). Defaults to `languages`. */
  namedLanguages?: string[];
  /** View mode: what a top-level attribute is CALLED (key → name), shown in place of its key
   *  — a template's label in the reader's language. The key stays in the tooltip. */
  labels?: Record<string, string>;
}

/** The bundle key of a type's name — translated where it is rendered. */
function typeKey<N extends NodeType>(type: N): `type_${N}` {
  return `type_${type}`;
}

function shorten(s: string, max = 80): string {
  return s.length > max ? `${s.slice(0, max - 3)}…` : s;
}

// ==================================================================== copy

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

// ==================================================================== image

/** Small thumbnail for an image-link value; opens the full image in a new tab. Falls back
 *  to the URL as text when it cannot be loaded or is not a renderable source. */
function ImageThumb({ url, size = "sm" }: { url: string; size?: "sm" | "md" }) {
  const t = useT(attrs);
  const [broken, setBroken] = useState(false);
  const src = url.trim();
  if (!isRenderableImageSrc(src) || broken) {
    return (
      <span className={s.imgBroken} title={broken ? t("imageBroken") : t("imageNotRenderable")}>
        {shorten(src)}
      </span>
    );
  }
  return (
    <a href={src} target="_blank" rel="noreferrer noopener" className={s.imgLink} title={src}>
      <img className={[s.thumb, size === "md" ? s.thumbMd : ""].join(" ")} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
    </a>
  );
}

// ==================================================================== link

/** A general link: the URL as an anchor that opens in a new tab. Only ever rendered for an
 *  http(s) URL (`isHttpUrl`), so no other scheme can become clickable. */
function LinkAnchor({ url }: { url: string }) {
  const href = url.trim();
  if (!isHttpUrl(href)) return <span className={s.imgBroken}>{shorten(href)}</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className={s.link} title={href}>
      {shorten(href.replace(/^https?:\/\//i, ""), 72)}
      <span className={s.ext} aria-hidden>↗</span>
    </a>
  );
}

// ==================================================================== view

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

// ==================================================================== edit

interface EditCtx {
  onKey: (id: string, key: string) => void;
  onType: (id: string, to: NodeType) => void;
  onValue: (id: string, v: AttrNode["value"]) => void;
  onUnit: (id: string, unit: string) => void;
  onTexts: (id: string, texts: LanguageText[]) => void;
  onRemove: (id: string) => void;
  /** the languages that name a text per language here (see `isLanguageTexts`) */
  named: readonly string[];
  onToggle: (id: string) => void;
  onAdd: (parentId: string | null, kind: NodeType) => void;
}

function Adders({ parentId, ctx, root, onImport, getJson }: { parentId: string | null; ctx: EditCtx; root?: boolean; onImport?: () => void; getJson?: () => JsonObject }) {
  const t = useT(attrs);
  return (
    <div className={[s.adders, root ? s.rootAdders : ""].join(" ")}>
      <button type="button" className={s.adderBtn} onClick={() => ctx.onAdd(parentId, "text")}>
        {t("addField")}
      </button>
      <button type="button" className={s.adderBtn} onClick={() => ctx.onAdd(parentId, "object")}>
        {t("addObject")}
      </button>
      <button type="button" className={s.adderBtn} onClick={() => ctx.onAdd(parentId, "list")}>
        {t("addList")}
      </button>
      {(onImport || getJson) && <span className={s.spacer} />}
      {getJson && <CopyJsonButton getJson={getJson} />}
      {onImport && (
        <button type="button" className={s.adderBtn} onClick={onImport} title={t("importJsonTitle")}>
          {t("importJson")}
        </button>
      )}
    </div>
  );
}

/** A text per language: one input per language, and a way to add another. */
function TextsInput({ texts, disabled, onTexts, named }: { texts: LanguageText[]; disabled?: boolean; onTexts: (texts: LanguageText[]) => void; named: readonly string[] }) {
  const t = useT(attrs);
  const tc = useT(common);
  const [adding, setAdding] = useState("");
  const code = languageCode(adding);
  const taken = code !== null && texts.some((x) => (languageCode(x.lang) ?? x.lang) === code);
  // what is stored must be readable as a text per language again: one of its languages has to be a named one
  const filled = texts.filter((x) => x.text !== "");
  const unnamed = filled.length > 0 && !filled.some((x) => named.includes(x.lang) || NAMED_LANGUAGES.includes(x.lang));
  const add = () => {
    if (!code || taken) return;
    onTexts([...texts, { lang: code, text: "" }]);
    setAdding("");
  };
  return (
    <div className={s.textsEdit} data-texts>
      {texts.map((x, i) => (
        <div key={x.lang} className={s.textsRow}>
          <span className={s.langTag}>{x.lang.toUpperCase()}</span>
          <Input
            size_="sm"
            lang={x.lang}
            disabled={disabled}
            value={x.text}
            onChange={(e) => onTexts(texts.map((y, j) => (j === i ? { ...y, text: e.target.value } : y)))}
            placeholder={t("valuePlaceholder")}
            aria-label={x.lang.toUpperCase()}
          />
          <button type="button" className={s.remove} disabled={disabled || texts.length <= 1} onClick={() => onTexts(texts.filter((_, j) => j !== i))} aria-label={`${tc("remove")} ${x.lang.toUpperCase()}`} title={`${tc("remove")} ${x.lang.toUpperCase()}`}>
            ×
          </button>
        </div>
      ))}
      {!disabled && (
        <div className={s.textsRow}>
          <span className={s.langTag}>＋</span>
          <Input
            size_="sm"
            mono
            className={adding.trim() && (!code || taken) ? s.dup : undefined}
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
            placeholder={t("addLanguagePlaceholder")}
            title={t("addLanguageTitle")}
            aria-label={t("addLanguage")}
          />
          <button type="button" className={s.adderBtn} disabled={!code || taken} onClick={add}>{t("addLanguage")}</button>
        </div>
      )}
      {unnamed && <div className={[s.textsNote, "mdpp-xs"].join(" ")}>{t("textsNeedNamed", { languages: [...new Set([...named, ...NAMED_LANGUAGES])].map((l) => l.toUpperCase()).join(", ") })}</div>}
    </div>
  );
}

function LeafInput({ node, disabled, onValue, onUnit, onTexts, named }: { node: AttrNode; disabled?: boolean; onValue: (v: AttrNode["value"]) => void; onUnit: (u: string) => void; onTexts: (texts: LanguageText[]) => void; named: readonly string[] }) {
  const t = useT(attrs);
  switch (node.type) {
    case "texts":
      return <TextsInput texts={node.texts ?? []} disabled={disabled} onTexts={onTexts} named={named} />;
    case "number":
      return (
        <Input
          size_="sm"
          type="number"
          step="any"
          disabled={disabled}
          value={node.value === null || node.value === undefined ? "" : String(node.value)}
          onChange={(e) => onValue(e.target.value === "" ? null : Number(e.target.value))}
          placeholder={t("numberPlaceholder")}
        />
      );
    case "quantity":
      return (
        <div className={s.qtyEdit}>
          <Input
            size_="sm"
            type="number"
            step="any"
            disabled={disabled}
            value={node.value === null || node.value === undefined ? "" : String(node.value)}
            onChange={(e) => onValue(e.target.value === "" ? null : Number(e.target.value))}
            placeholder={t("numberPlaceholder")}
          />
          <Input
            size_="sm"
            className={s.unitInput}
            disabled={disabled}
            value={node.unit ?? ""}
            onChange={(e) => onUnit(e.target.value)}
            placeholder={t("unitPlaceholder")}
            title={t("unitTitle")}
            aria-label={t("unitPlaceholder")}
          />
        </div>
      );
    case "boolean":
      return (
        <div className={s.boolCell}>
          <Toggle checked={node.value === true} disabled={disabled} onChange={(v) => onValue(v)} label={node.value ? "true" : "false"} />
        </div>
      );
    case "date":
      return <Input size_="sm" type="date" disabled={disabled} value={typeof node.value === "string" ? node.value : ""} onChange={(e) => onValue(e.target.value)} />;
    case "link": {
      const url = typeof node.value === "string" ? node.value : "";
      return (
        <div className={s.imgEdit}>
          <Input size_="sm" type="url" mono disabled={disabled} value={url} placeholder="https://…" onChange={(e) => onValue(e.target.value)} title={t("linkTitle")} />
          {isHttpUrl(url) && (
            <a href={url.trim()} target="_blank" rel="noreferrer noopener" className={s.openLink} title={t("openTitle")}>
              {t("open")}
            </a>
          )}
        </div>
      );
    }
    case "image": {
      const url = typeof node.value === "string" ? node.value : "";
      return (
        <div className={s.imgEdit}>
          <Input size_="sm" type="url" mono disabled={disabled} value={url} placeholder="https://…/photo.jpg" onChange={(e) => onValue(e.target.value)} title={t("imageTitle")} />
          {/* keyed by the address: a load that failed while it was being typed must not stick */}
          {url.trim() && <ImageThumb key={url.trim()} url={url} />}
        </div>
      );
    }
    default:
      return <Input size_="sm" disabled={disabled} value={node.value === null || node.value === undefined ? "" : String(node.value)} onChange={(e) => onValue(e.target.value)} placeholder={t("valuePlaceholder")} />;
  }
}

function EditRow({
  node,
  inList,
  dup,
  readOnly,
  keyLocked,
  ctx,
  provenance,
}: {
  node: AttrNode;
  inList: boolean;
  dup: boolean;
  readOnly: boolean;
  /** The name cannot be changed here (the host's `fixedKeys`); everything else can. */
  keyLocked?: boolean;
  ctx: EditCtx;
  provenance?: AttrProvenance;
}) {
  const t = useT(attrs);
  const tc = useT(common);
  const complex = isComplex(node.type);
  const dups = complex && node.type === "object" ? duplicateKeys(node.children) : new Set<string>();
  const row = (
    <div className={[s.erow, readOnly ? s.readonly : ""].join(" ")}>
      {complex ? (
        <button type="button" className={s.toggle} onClick={() => ctx.onToggle(node.id)} aria-label={node.collapsed ? t("expand") : t("collapse")}>
          {node.collapsed ? "▶" : "▼"}
        </button>
      ) : (
        <span className={s.togglePlaceholder} />
      )}
      {inList ? (
        <span className={s.indexBox}>[{node.key}]</span>
      ) : (
        <Input size_="sm" mono className={dup ? s.dup : undefined} disabled={readOnly || keyLocked} value={node.key} placeholder={t("namePlaceholder")} onChange={(e) => ctx.onKey(node.id, e.target.value)} title={dup ? t("duplicateName") : undefined} />
      )}
      <Select size_="sm" disabled={readOnly} value={node.type} onChange={(e) => ctx.onType(node.id, e.target.value as NodeType)} options={NODE_TYPES.map((nt) => ({ value: nt, label: t(typeKey(nt)) }))} aria-label={t("typeLabel")} />
      {complex ? (
        <span className={s.summary}>
          <span>{t.n(node.type === "list" ? "items" : "fields", node.children.length)}</span>
        </span>
      ) : (
        <LeafInput node={node} disabled={readOnly} onValue={(v) => ctx.onValue(node.id, v)} onUnit={(u) => ctx.onUnit(node.id, u)} onTexts={(x) => ctx.onTexts(node.id, x)} named={ctx.named} />
      )}
      <button type="button" className={s.remove} disabled={readOnly} onClick={() => ctx.onRemove(node.id)} aria-label={tc("remove")} title={complex ? t("removeWithChildren") : tc("remove")}>
        ×
      </button>
      {provenance?.inherited && (
        <div className={[s.provEdit, "mdpp-xs", "mdpp-muted"].join(" ")}>
          {t("inheritedEditHint", { source: provenance.label ?? provenance.source })}
        </div>
      )}
    </div>
  );
  if (!complex) return row;
  return (
    <div className={s.ecomplex}>
      {row}
      {!node.collapsed && (
        <>
          <div className={s.children}>
            {node.children.map((c) => (
              <EditRow key={c.id} node={c} inList={node.type === "list"} dup={dups.has(c.key.trim())} readOnly={readOnly} ctx={ctx} />
            ))}
          </div>
          {!readOnly && <Adders parentId={node.id} ctx={ctx} />}
        </>
      )}
    </div>
  );
}

// ==================================================================== import

type ImportMode = "merge" | "replace";

/** Paste a JSON object. Types are inferred from the values exactly as they are for stored
 *  data, so a URL becomes a link, an image URL or `{"contentUrl": …}` an image link,
 *  `{value, unit}` a quantity. */
function ImportModal({ open, onClose, onApply, currentKeys }: { open: boolean; onClose: () => void; onApply: (obj: Record<string, unknown>, mode: ImportMode) => void; currentKeys: string[] }) {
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

// ==================================================================== component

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

  const [pendingType, setPendingType] = useState<{ id: string; to: NodeType; count: number } | null>(null);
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
    const viewNodes = fromJson(visibleValue, named);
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
                    <button type="button" className={s.adderBtn} onClick={() => setFold((f) => ({ collapsed: true, epoch: f.epoch + 1 }))} title={t("collapseAllTitle")}>
                      {t("collapseAll")}
                    </button>
                    <button type="button" className={s.adderBtn} onClick={() => setFold((f) => ({ collapsed: false, epoch: f.epoch + 1 }))} title={t("expandAllTitle")}>
                      {t("expandAll")}
                    </button>
                  </>
                )}
                {allowCopy && <CopyJsonButton getJson={() => visibleValue as JsonObject} />}
              </div>
            )}
          </>
        )}
      </div>
    );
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
      <Modal
        open={pendingType !== null}
        onClose={() => setPendingType(null)}
        title={t("discardTitle")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPendingType(null)}>
              {t("keepAsIs")}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (pendingType) emit(updateNode(nodes, pendingType.id, (n) => changeType(n, pendingType.to, pendingType.to === "texts" ? offered : [t.lang])));
                setPendingType(null);
              }}
            >
              {t("changeTo", { type: pendingType ? t(typeKey(pendingType.to)) : "" })}
            </Button>
          </>
        }
      >
        <p>
          {t.n("discardBody", pendingType?.count ?? 0, { type: pendingType ? t(typeKey(pendingType.to)) : "" })}
        </p>
      </Modal>
    </div>
  );
}

function hasComplex(n: AttrNode): boolean {
  return isComplex(n.type) || n.children.some(hasComplex);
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

export { fromJson, fromJsonValue, toJson, LEAF_TYPES };
export type { AttrNode, NodeType, LeafType, JsonObject };
