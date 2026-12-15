import { describe, expect, it } from "vitest";
import CASES from "./inference.cases.json";
import {
  addChild,
  changeType,
  coerceValue,
  duplicateKeys,
  fromJson,
  inferType,
  isImageObject,
  isQuantity,
  mergeImported,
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

  it("stores an image link whose address does not say so in the shape that does", () => {
    // chosen as "image link" in the editor: without the shape it would come back as a link
    expect(inferType(OPAQUE)).toBe("link");
    expect(toJson([newLeaf("image", "photo", OPAQUE)])).toEqual({ photo: WRAPPED });
    // and it survives the round trip, as an image leaf holding the bare address
    const [n] = fromJson({ photo: WRAPPED });
    expect(n.type).toBe("image");
    expect(n.value).toBe(OPAQUE);
    expect(n.children).toEqual([]);
    expect(toJson([n])).toEqual({ photo: WRAPPED });
    expect(inferType(WRAPPED)).toBe("image");
  });

  it("never wraps an address that says it is an image, so existing data is not rewritten", () => {
    for (const url of ["https://cdn.example/p/jacket.jpg", "https://cdn.example/img/abc?fm=webp", "data:image/png;base64,iVBORw0KGgo="]) {
      expect(toJson([newLeaf("image", "photo", url)])).toEqual({ photo: url });
      expect(toJson(fromJson({ photo: url }))).toEqual({ photo: url });
    }
  });

  it("writes back what arrived wrapped exactly as it arrived, whatever its address", () => {
    // an API client may wrap any address; opening the product and saving must not rewrite it
    for (const contentUrl of [OPAQUE, "https://cdn.example/a.png", "", "not an address", `  ${OPAQUE}  `, "data:image/png;base64,AA"]) {
      const v = { photo: { contentUrl } };
      const [n] = fromJson(v);
      expect(n.type).toBe("image");
      expect(toJson([n])).toEqual(v);
    }
    // and it stays wrapped while its address is edited: the choice was made, it is kept
    const [n] = fromJson({ photo: WRAPPED });
    expect(toJson([{ ...n, value: "https://cdn.example/p/jacket.jpg" }])).toEqual({ photo: { contentUrl: "https://cdn.example/p/jacket.jpg" } });
  });

  it("keeps the choice 'image link' for whatever was typed, and stores nothing for nothing", () => {
    expect(toJson([newLeaf("image", "photo", "")])).toEqual({ photo: "" });
    expect(toJson([newLeaf("image", "photo", "   ")])).toEqual({ photo: "   " });
    expect(toJson([newLeaf("image", "photo", `  ${OPAQUE}  `)])).toEqual({ photo: WRAPPED }); // trimmed
    // not something a page can draw — still an image link after a reload, shown as broken, not turned into text
    for (const typed of ["not a url", "cdn.example/photo", "javascript:alert(1)"]) {
      const stored = toJson([newLeaf("image", "photo", typed)]);
      expect(stored).toEqual({ photo: { contentUrl: typed } });
      expect(fromJson(stored)[0].type).toBe("image");
    }
    // while typing: each state is stored as what it is at that moment
    const typing = (value: string) => toJson([newLeaf("image", "p", value)]).p;
    expect(typing("https://e.com/a.jp")).toEqual({ contentUrl: "https://e.com/a.jp" });
    expect(typing("https://e.com/a.jpg")).toBe("https://e.com/a.jpg");
    expect(typing("https://e.com/a.jpgx")).toEqual({ contentUrl: "https://e.com/a.jpgx" });
  });

  it("saving twice changes nothing more", () => {
    for (const v of ["", "not a url", OPAQUE, WRAPPED, "https://cdn.example/a.jpg", { contentUrl: "https://cdn.example/a.jpg" }]) {
      const once = toJson([{ ...fromJson({ p: v })[0], type: "image" as const }]);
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
    // a type chosen by hand starts from the value alone: image → text → image of a .jpg is a plain string
    const jpg = fromJson({ photo: { contentUrl: "https://cdn.example/a.jpg" } })[0];
    expect(toJson([changeType(changeType(jpg, "text"), "image")])).toEqual({ photo: "https://cdn.example/a.jpg" });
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
