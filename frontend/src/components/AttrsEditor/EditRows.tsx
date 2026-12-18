import { useState } from "react";
import { Input, Select } from "../../design/Field";
import { Toggle } from "../../design/Toggle";
import { attrs } from "../../i18n/bundles/attrs";
import { common } from "../../i18n/bundles/common";
import { useT } from "../../i18n/translate";
import { CopyJsonButton } from "./CopyJsonButton";
import { AttrNode, JsonObject, LanguageText, NAMED_LANGUAGES, NODE_TYPES, NodeType, duplicateKeys, isComplex, isHttpUrl, languageCode } from "./model";
import type { AttrProvenance } from "./types";
import { ImageThumb, typeKey } from "./values";
import s from "./AttrsEditor.module.css";

/** What a row may ask of the editor that holds the tree. */
export interface EditCtx {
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

export function Adders({ parentId, ctx, root, onImport, getJson }: { parentId: string | null; ctx: EditCtx; root?: boolean; onImport?: () => void; getJson?: () => JsonObject }) {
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

/** A number, or nothing: an emptied box is `null`, not 0. */
function NumberInput({ node, disabled, onValue }: { node: AttrNode; disabled?: boolean; onValue: (v: AttrNode["value"]) => void }) {
  const t = useT(attrs);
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
}

function LeafInput({ node, disabled, onValue, onUnit, onTexts, named }: { node: AttrNode; disabled?: boolean; onValue: (v: AttrNode["value"]) => void; onUnit: (u: string) => void; onTexts: (texts: LanguageText[]) => void; named: readonly string[] }) {
  const t = useT(attrs);
  switch (node.type) {
    case "texts":
      return <TextsInput texts={node.texts ?? []} disabled={disabled} onTexts={onTexts} named={named} />;
    case "number":
      return <NumberInput node={node} disabled={disabled} onValue={onValue} />;
    case "quantity":
      return (
        <div className={s.qtyEdit}>
          <NumberInput node={node} disabled={disabled} onValue={onValue} />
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

export function EditRow({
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
