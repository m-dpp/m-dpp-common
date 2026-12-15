import { describe, expect, it } from "vitest";
import CASES from "./inference.cases.json";
import {
  addChild,
  changeType,
  coerceValue,
  duplicateKeys,
  fromJson,
  fromJsonValue,
  inferType,
  isImageObject,
  isLanguageTexts,
  isQuantity,
  languageCode,
  mergeImported,
  nodeToJson,
  newComplex,
  parseImportedJson,
  newLeaf,
  removeNode,
  toJson,
  updateNode,
} from "./model";

const SAMPLE = {
  product_name: "Merino Knit Jacket",
  weight_gsm: 320,
  recyclable: true,
  production_date: "2026-03-15",
  note: null,
  care: { wash: { temp_c: 30, cycle: "wool" }, dry: "flat" },
  certifications: ["RWS", { scheme: "GRS", id: 42 }],
};

describe("inferType", () => {
  it("maps JSON values to node types", () => {
    expect(inferType("x")).toBe("text");
    expect(inferType(3)).toBe("number");
    expect(inferType(false)).toBe("boolean");
    expect(inferType("2026-03-15")).toBe("date");
    expect(inferType("2026-03-15T10:00:00Z")).toBe("text");
    expect(inferType(null)).toBe("text");
    expect(inferType([])).toBe("list");
    expect(inferType({})).toBe("object");
  });

  it("recognises an address that names its format as an image link, never by scheme alone", () => {
    expect(inferType("https://cdn.example/p/jacket.jpg")).toBe("image");
    expect(inferType("https://cdn.example/p/jacket.PNG?w=400#x")).toBe("image");
    expect(inferType("http://cdn.example/a.webp")).toBe("image");
    expect(inferType("data:image/png;base64,iVBORw0KGgo=")).toBe("image");
    // image CDNs name the format in the query instead of the path
    expect(inferType("https://images.unsplash.com/photo-1579206464424-7e43a81cadc1?w=640&fm=jpg&crop=entropy")).toBe("image");
    expect(inferType("https://cdn.example/img/abc?format=WEBP")).toBe("image");
    expect(inferType("https://cdn.example/img/abc?fm=pdf")).toBe("link"); // a URL, just not an image
    expect(inferType("https://example.com/product/123")).toBe("link");
    expect(inferType("https://example.com/report.pdf")).toBe("link");
    expect(inferType("javascript:alert(1).png")).toBe("text");
    expect(inferType("photo.jpg")).toBe("text");
  });
});

// One list of cases, run here AND by passport-app (backend/tests/inference_cases.json is the
// same file): the viewer reads a value exactly as this editor does, or one of the two fails.
describe("inferType — the cases shared with passport-app", () => {
  it.each((CASES as { cases: { value: unknown; type: string; why?: string }[] }).cases.map((c) => [JSON.stringify(c.value).slice(0, 70), c] as const))(
    "%s",
    (_label, c) => {
      expect(inferType(c.value)).toBe(c.type);
    },
  );

  it("longer than 4096 characters is text, whatever it looks like", () => {
    expect(inferType("https://cdn.example/" + "a".repeat(4096) + ".jpg")).toBe("text");
    expect(inferType("https://cdn.example/" + "a".repeat(4000) + ".jpg")).toBe("image");
  });
});

describe("fromJson / toJson", () => {
  it("round-trips nested objects and lists", () => {
    expect(toJson(fromJson(SAMPLE))).toEqual(SAMPLE);
  });

  it("indexes list children and keeps order", () => {
    const [list] = fromJson({ l: [1, 2, 3] });
    expect(list.children.map((c) => c.key)).toEqual(["0", "1", "2"]);
    expect(toJson([list])).toEqual({ l: [1, 2, 3] });
  });

  it("skips empty keys and lets the last duplicate win", () => {
    const nodes = [newLeaf("text", "", "ignored"), newLeaf("text", "a", "1"), newLeaf("text", "a", "2")];
    expect(toJson(nodes)).toEqual({ a: "2" });
    expect([...duplicateKeys(nodes)]).toEqual(["a"]);
  });

  it("emits null for an empty number", () => {
    expect(toJson([newLeaf("number", "n")])).toEqual({ n: null });
  });
});

describe("coercion", () => {
  it("coerces sensibly", () => {
    expect(coerceValue("12.5", "number")).toBe(12.5);
    expect(coerceValue("abc", "number")).toBeNull();
    expect(coerceValue(true, "number")).toBe(1);
    expect(coerceValue("yes", "boolean")).toBe(true);
    expect(coerceValue(0, "boolean")).toBe(false);
    expect(coerceValue("2026-01-02", "date")).toBe("2026-01-02");
    expect(coerceValue("nope", "date")).toBe("");
    expect(coerceValue(7, "text")).toBe("7");
    expect(coerceValue(null, "text")).toBe("");
    expect(coerceValue("https://x/y.jpg", "image")).toBe("https://x/y.jpg");
    expect(coerceValue("not a url", "image")).toBe("not a url"); // kept — the user is editing it
    expect(coerceValue(42, "image")).toBe("");
  });

  it("round-trips an image link whose address names its format as a plain string", () => {
    const v = { photo: "https://cdn.example/p/jacket.jpg" };
    const [n] = fromJson(v);
    expect(n.type).toBe("image");
    expect(toJson([n])).toEqual(v);
  });

  // ---- an image link whose address does not say it is an image

  const OPAQUE = "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRO6jkJ&s=10";
  const WRAPPED = { contentUrl: OPAQUE };

  const JPG = "https://cdn.example/p/jacket.jpg";

  it("stores an image link as {contentUrl}: the structure says what it is, not the address", () => {
    // chosen as "image link" in the editor — whatever the address looks like
    for (const url of [OPAQUE, JPG, "https://cdn.example/img/abc?fm=webp", "data:image/png;base64,iVBORw0KGgo=", "not a url", "cdn.example/photo"]) {
      const stored = toJson([newLeaf("image", "photo", url)]);
      expect(stored).toEqual({ photo: { contentUrl: url } });
      const [n] = fromJson(stored);
      expect(n.type).toBe("image");
      expect(n.value).toBe(url);
      expect(toJson([n])).toEqual(stored);
    }
    expect(toJson([newLeaf("image", "photo", `  ${OPAQUE}  `)])).toEqual({ photo: WRAPPED }); // trimmed
    expect(toJson([newLeaf("image", "photo", "")])).toEqual({ photo: "" }); // nothing typed, nothing stored
    expect(inferType(OPAQUE)).toBe("link"); // a bare address that does not say so is a link
  });

  it("leaves a bare image address from before the structure as it is, until someone changes it", () => {
    const [n] = fromJson({ photo: JPG });
    expect(n.type).toBe("image");
    expect(toJson([n])).toEqual({ photo: JPG }); // opened and saved: untouched
    expect(toJson([{ ...n, value: "https://cdn.example/other.png" }])).toEqual({ photo: "https://cdn.example/other.png" });
    expect(toJson([{ ...n, value: OPAQUE }])).toEqual({ photo: WRAPPED }); // no longer says so itself
    // the type chosen again by hand: the structure
    expect(toJson([changeType(changeType(n, "text"), "image")])).toEqual({ photo: { contentUrl: JPG } });
  });

  it("writes back what arrived in the structure exactly as it arrived", () => {
    for (const contentUrl of [OPAQUE, JPG, "", "not an address", `  ${OPAQUE}  `]) {
      const v = { photo: { contentUrl } };
      expect(toJson(fromJson(v))).toEqual(v);
    }
  });

  it("saving twice changes nothing more", () => {
    for (const v of ["", "not a url", OPAQUE, WRAPPED, JPG, { contentUrl: JPG }]) {
      const once = toJson([changeType(changeType(fromJson({ p: v })[0], "text"), "image")]);
      expect(toJson(fromJson(once))).toEqual(once);
    }
  });

  it("the shape is exact: any other object is an ordinary object", () => {
    expect(isImageObject(WRAPPED)).toBe(true);
    expect(inferType({ ...WRAPPED, caption: "front" })).toBe("object");
    expect(inferType({ "@type": "ImageObject", contentUrl: OPAQUE })).toBe("object"); // no JSON-LD in stored data
    expect(inferType({ contentUrl: 42 })).toBe("object");
    expect(inferType({ contentUrl: [OPAQUE] })).toBe("object");
    expect(inferType({ url: OPAQUE })).toBe("object");
    // and such an object round-trips untouched
    const odd = { pic: { ...WRAPPED, caption: "front" } };
    expect(toJson(fromJson(odd))).toEqual(odd);
  });

  it("keeps the choice inside lists and objects, and drops it when the type changes", () => {
    const v = { photos: ["https://cdn.example/a.jpg", WRAPPED], more: { detail: WRAPPED } };
    const nodes = fromJson(v);
    expect(nodes[0].children.map((c) => c.type)).toEqual(["image", "image"]);
    expect(toJson(nodes)).toEqual(v);
    const [n] = fromJson({ photo: WRAPPED });
    expect(toJson([changeType(n, "link")])).toEqual({ photo: OPAQUE });
    expect(toJson([changeType(n, "text")])).toEqual({ photo: OPAQUE });
    expect(toJson([changeType(newLeaf("link", "photo", OPAQUE), "image")])).toEqual({ photo: WRAPPED });
  });

  it("changeType complex → leaf drops the subtree, leaf → complex starts empty", () => {
    const obj = addChild([newComplex("object", "o")], null, newLeaf("text", "x"));
    const o = obj[0];
    const withChild = addChild(obj, o.id, newLeaf("text", "k", "v"))[0];
    expect(withChild.children).toHaveLength(1);
    const asText = changeType(withChild, "text");
    expect(asText.type).toBe("text");
    expect(asText.children).toEqual([]);
    const asList = changeType(newLeaf("number", "n", 3), "list");
    expect(asList.type).toBe("list");
    expect(asList.children).toEqual([]);
  });

  it("object ⇄ list keeps children", () => {
    const [o] = fromJson({ o: { a: 1, b: 2 } });
    const l = changeType(o, "list");
    expect(toJson([l])).toEqual({ o: [1, 2] });
    expect(toJson([changeType(l, "object")])).toEqual({ o: { a: 1, b: 2 } });
  });
});

describe("tree ops", () => {
  it("update / remove are immutable and reach any depth", () => {
    const nodes = fromJson(SAMPLE);
    const care = nodes.find((n) => n.key === "care")!;
    const wash = care.children.find((n) => n.key === "wash")!;
    const temp = wash.children.find((n) => n.key === "temp_c")!;

    const updated = updateNode(nodes, temp.id, (n) => ({ ...n, value: 40 }));
    expect(updated).not.toBe(nodes);
    expect((toJson(updated).care as any).wash.temp_c).toBe(40);
    expect((toJson(nodes).care as any).wash.temp_c).toBe(30);

    const removed = removeNode(nodes, wash.id);
    expect((toJson(removed).care as any)).toEqual({ dry: "flat" });
    expect(removeNode(nodes, "missing")).toBe(nodes);
  });
});

describe("link", () => {
  it("is any http(s) URL that is not an image — never another scheme", () => {
    expect(inferType("https://example.com/care-instructions")).toBe("link");
    expect(inferType("http://example.com")).toBe("link");
    expect(inferType("https://example.com/report.pdf")).toBe("link");
    expect(inferType("https://cdn.example/p/jacket.jpg")).toBe("image");
    expect(inferType("ftp://example.com/x")).toBe("text");
    expect(inferType("javascript:alert(1)")).toBe("text");
    expect(inferType("example.com/no-scheme")).toBe("text");
    expect(inferType("https://not a url")).toBe("text");
  });

  it("round-trips as a plain string", () => {
    const v = { care: "https://example.com/care" };
    const [n] = fromJson(v);
    expect(n.type).toBe("link");
    expect(toJson([n])).toEqual(v);
  });
});

describe("quantity", () => {
  it("is exactly {value, unit} with a numeric (or null) value", () => {
    expect(isQuantity({ value: 12, unit: "cm" })).toBe(true);
    expect(isQuantity({ value: null, unit: "cm" })).toBe(true);
    expect(isQuantity({ value: 12, unit: "cm", extra: 1 })).toBe(false);
    expect(isQuantity({ value: "12", unit: "cm" })).toBe(false);
    expect(isQuantity({ value: 12 })).toBe(false);
    expect(isQuantity([12, "cm"])).toBe(false);
    expect(inferType({ value: 12, unit: "cm" })).toBe("quantity");
    expect(inferType({ value: 12, unit: "cm", note: "x" })).toBe("object");
  });

  it("round-trips, and collapses to a bare number when the unit is cleared", () => {
    const v = { width: { value: 30, unit: "cm" } };
    const [n] = fromJson(v);
    expect(n.type).toBe("quantity");
    expect(n.value).toBe(30);
    expect(n.unit).toBe("cm");
    expect(toJson([n])).toEqual(v);
    expect(toJson([{ ...n, unit: "  " }])).toEqual({ width: 30 });
    expect(toJson([{ ...n, value: null }])).toEqual({ width: { value: null, unit: "cm" } });
  });

  it("number ⇄ quantity keeps the number; leaving quantity drops the unit", () => {
    const q = changeType(newLeaf("number", "w", 320), "quantity");
    expect(q.type).toBe("quantity");
    expect(q.value).toBe(320);
    expect(q.unit).toBe("");
    const back = changeType({ ...q, unit: "gsm" }, "number");
    expect(back.value).toBe(320);
    expect(back.unit).toBeUndefined();
    expect(toJson([back])).toEqual({ w: 320 });
    expect(coerceValue("12.5", "quantity")).toBe(12.5);
    expect(coerceValue("abc", "quantity")).toBeNull();
  });
});

describe("import", () => {
  it("merge replaces an existing key in place and appends new ones", () => {
    const nodes = fromJson({ a: 1, b: "two", c: true });
    const merged = mergeImported(nodes, { b: "TWO", d: "https://example.com/d" });
    expect(merged.map((n) => n.key)).toEqual(["a", "b", "c", "d"]);
    expect(toJson(merged)).toEqual({ a: 1, b: "TWO", c: true, d: "https://example.com/d" });
    expect(merged[3].type).toBe("link");
    // the original is untouched
    expect(toJson(nodes)).toEqual({ a: 1, b: "two", c: true });
  });

  it("replace discards the current tree", () => {
    const nodes = fromJson({ a: 1 });
    expect(toJson(mergeImported(nodes, { z: { value: 1, unit: "kg" } }, "replace"))).toEqual({ z: { value: 1, unit: "kg" } });
  });

  it("parses only a JSON object, with a readable error otherwise", () => {
    expect(parseImportedJson('{"a": 1}')).toEqual({ a: 1 });
    expect(() => parseImportedJson("[1, 2]")).toThrow(/must be an object/);
    expect(() => parseImportedJson('"x"')).toThrow(/must be an object/);
    expect(() => parseImportedJson("{a: 1}")).toThrow(/Not valid JSON/);
  });
});

describe("a text per language", () => {
  it("is an object of language codes and texts with a NAMED language among them", () => {
    expect(isLanguageTexts({ en: "Wash cold", nl: "Koud wassen", de: "Kalt waschen" })).toBe(true);
    expect(isLanguageTexts({ nl: "Koud wassen" })).toBe(true);
    // short keys alone do not make languages: nothing here is named
    expect(isLanguageTexts({ id: "A-1", no: "B-2" })).toBe(false);
    expect(isLanguageTexts({ de: "Kalt" })).toBe(false);
    expect(isLanguageTexts({ de: "Kalt" }, ["de"])).toBe(true);
    expect(isLanguageTexts({ "pt-BR": "Lavar", en: "Wash" })).toBe(true);
    expect(isLanguageTexts({ en: "x", note: "y" })).toBe(false);
    expect(isLanguageTexts({ en: 1 })).toBe(false);
    expect(isLanguageTexts({})).toBe(false);
    expect(isLanguageTexts(["en"])).toBe(false);
    // the JSON shape is still an object: `inferType` (shared with passport-app) is untouched
    expect(inferType({ en: "x" })).toBe("object");
  });

  it("round-trips, at any depth, and stores only languages that have a text", () => {
    const value = { care: { en: "Wash cold", de: "Kalt waschen" }, parts: [{ en: "Sleeve", nl: "Mouw" }], sku: { id: "A-1" } };
    const nodes = fromJson(value);
    expect(nodes[0].type).toBe("texts");
    expect(nodes[1].children[0].type).toBe("texts");
    expect(nodes[2].type).toBe("object");
    expect(toJson(nodes)).toEqual(value);
    const edited = { ...nodes[0], raw: undefined, texts: [{ lang: "en", text: "Wash cold" }, { lang: "de", text: "" }, { lang: "x", text: "no code" }, { lang: "FR", text: "Laver" }] };
    expect(nodeToJson(edited)).toEqual({ en: "Wash cold", fr: "Laver" });
    // nothing left: an empty text, so the attribute itself stays
    expect(nodeToJson({ ...edited, texts: [{ lang: "en", text: "" }] })).toBe("");
    // a context that names German reads `{"de": …}` as a text per language
    expect(fromJson({ care: { de: "Kalt" } }, ["de"])[0].type).toBe("texts");
    expect(fromJson({ care: { de: "Kalt" } })[0].type).toBe("object");
  });

  it("is made from one text and goes back to one", () => {
    const one = fromJsonValue("care", "Wash cold");
    const many = changeType(one, "texts", ["en", "nl", "de"]);
    expect(many.texts).toEqual([{ lang: "en", text: "Wash cold" }, { lang: "nl", text: "" }, { lang: "de", text: "" }]);
    expect(nodeToJson(many)).toEqual({ en: "Wash cold" });
    const filled = { ...many, texts: [{ lang: "en", text: "Wash cold" }, { lang: "nl", text: "Koud wassen" }] };
    expect(nodeToJson(changeType(filled, "text", ["nl"]))).toBe("Koud wassen");
    expect(nodeToJson(changeType(filled, "text", ["fr"]))).toBe("Wash cold");
    expect(nodeToJson(changeType(filled, "object"))).toEqual({ en: "Wash cold", nl: "Koud wassen" });
    expect(languageCode("pt-br")).toBe("pt-BR");
    expect(languageCode("german")).toBeNull();
  });
});

describe("a text per language that nobody touched", () => {
  it("goes back exactly as it came", () => {
    // a loose spelling, an empty text: what is stored is not ours to tidy on somebody else's save
    const value = { care: { en: "Wash cold", "pt-br": "Lavar", de: "" } };
    const nodes = fromJson(value);
    expect(nodes[0].type).toBe("texts");
    expect(JSON.stringify(toJson(nodes))).toBe(JSON.stringify(value));
    // once it is edited, only what has a text is written
    const edited = { ...nodes[0], raw: undefined };
    expect(nodeToJson(edited)).toEqual({ en: "Wash cold", "pt-br": "Lavar" });
    // read as an object again: the same entries, no language that was not stored
    const many = changeType(fromJsonValue("care", "x"), "texts", ["en", "nl"]);
    expect(nodeToJson(changeType(many, "object"))).toEqual({ en: "x" });
  });
});
