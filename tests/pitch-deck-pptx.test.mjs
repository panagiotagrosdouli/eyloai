import test from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { createPitchDeckPptx } from "../src/lib/pitch-deck-pptx.mjs";

const deck = { deck_title: "Research concept", slides: [
  { title: "Problem & evidence", headline: "Need and source detail", bullets: ["First claim <review>", "A & B"], evidence_ids: ["P1"] },
  { title: "Next steps", headline: "Test the hypothesis", bullets: ["Pilot plan"], evidence_ids: [] },
] };

test("editable PPTX package contains valid archive entries and selectable slide text", () => {
  const files = unzipSync(createPitchDeckPptx(deck));
  const text = (path) => strFromU8(files[path]);
  assert.ok(files["[Content_Types].xml"]);
  assert.ok(files["ppt/presentation.xml"]);
  assert.match(text("ppt/presentation.xml"), /<p:sldId /g);
  assert.match(text("ppt/presentation.xml"), /rId3/);
  const slide = text("ppt/slides/slide1.xml");
  assert.match(slide, /Problem &amp; evidence/);
  assert.match(slide, /First claim &lt;review&gt;/);
  assert.match(slide, /Evidence IDs: P1/);
  assert.match(slide, /<p:sp>/); // Native editable PowerPoint text shapes.
  assert.match(text("ppt/slides/slide2.xml"), /Test the hypothesis/);
  assert.match(text("ppt/slides/_rels/slide1.xml.rels"), /slideLayout1.xml/);
});

test("PPTX exporter rejects malformed or oversized decks", () => {
  assert.throws(() => createPitchDeckPptx({ slides: [] }), /1 to 50/);
  assert.throws(() => createPitchDeckPptx({ slides: [{ title: "x".repeat(4001), headline: "", bullets: [] }] }), /unsupported field or length/);
});

test("Greek slide content survives editable Open XML export and excess bullets fail explicitly", () => {
 const slides = [{title: "Ερευνητική πρόταση", headline: "English & Ελληνικά", bullets: ["Δεδομένα"], evidence_ids: []}];
 const files = unzipSync(createPitchDeckPptx({slides}));
 assert.match(strFromU8(files["ppt/slides/slide1.xml"]), /Ερευνητική πρόταση/);
 assert.match(strFromU8(files["ppt/slides/slide1.xml"]), /English &amp; Ελληνικά/);
 assert.throws(() => createPitchDeckPptx({slides: [{...slides[0], bullets: Array(7).fill("x")}]}), /unsupported/);
});
