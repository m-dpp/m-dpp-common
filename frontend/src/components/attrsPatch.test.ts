import { describe, expect, it } from "vitest";
import { fromJson, toJson, updateNode } from "./AttrsEditor/model";
import { attrsPatch } from "./attrsPatch";

const OPAQUE = "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRO6jkJ&s=10";
const WRAPPED = { contentUrl: OPAQUE };

// What the editor sends is the DIFFERENCE between what it loaded and what it holds. A value
// that changes shape merely by being opened would be sent as a change nobody made: a history
// entry for an untouched attribute, and a refused save where that attribute is read-only.
describe("attrsPatch after a trip through the editor", () => {
  const orig = {
    photo: WRAPPED,
    cover: "https://cdn.example/a.jpg",
    wrapped_jpg: { contentUrl: "https://cdn.example/a.jpg" },
    gallery: ["https://cdn.example/a.jpg", WRAPPED, OPAQUE],
    nested: { pic: WRAPPED },
    w: { value: 30, unit: "cm" },
    n: 1,
  };

  it("names nothing when nothing was touched", () => {
    expect(attrsPatch(orig, toJson(fromJson(orig)))).toEqual({});
  });

  it("names only the attribute that was changed", () => {
    const nodes = fromJson(orig);
    const n = nodes.find((x) => x.key === "n")!;
    expect(attrsPatch(orig, toJson(updateNode(nodes, n.id, (x) => ({ ...x, value: 2 }))))).toEqual({ n: 2 });
  });

  it("leaves an object that only resembles an image link alone", () => {
    const bag = { media: { contentUrl: OPAQUE, caption: "front" }, typed: { "@type": "ImageObject", contentUrl: OPAQUE } };
    expect(attrsPatch(bag, toJson(fromJson(bag)))).toEqual({});
  });
});
