import type { JsonObject } from "./model";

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
