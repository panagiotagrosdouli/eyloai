import test from "node:test";
import assert from "node:assert/strict";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { unzipSync } from "fflate";
import { readFileSync } from "node:fs";
import { CV_TAG, EMPTY_CV, CV_TEMPLATES, createCvDocx, createCvPdf, cvPlainText, parseCvNote, serializeCv, validateCvDraft } from "../src/lib/cv-builder.mjs";

const cv = { ...EMPTY_CV, name: "Ada Example", headline: "Research Scientist", email: "ada@example.org", website: "https://example.org", summary: "Studies responsible data systems.", skills: "Methods\nPython", experience: "Research fellow · Example Lab · 2022–2025\nBuilt reproducible workflows", education: "PhD · Example University", publications: "Example et al. (2025)" };

test("CV note roundtrip validates content and ignores unrelated notes", () => {
  const note = { tags: [CV_TAG], content: serializeCv(cv) };
  assert.deepEqual(parseCvNote(note), cv);
  assert.equal(parseCvNote({ ...note, tags: ["other"] }), null);
  assert.equal(parseCvNote({ ...note, content: "{}" }), null);
  assert.deepEqual(parseCvNote({ ...note, content: JSON.stringify({ format: "eylo-cv", version: 1, cv: Object.fromEntries(Object.entries(cv).filter(([key]) => key !== "template")) }) }), cv);
  assert.throws(() => validateCvDraft({ ...cv, template: "untrusted" }), /supported CV template/);
  assert.equal(serializeCv(cv) && JSON.parse(serializeCv(cv)).version, 2);
  assert.equal(Object.keys(CV_TEMPLATES).length, 3);
  assert.equal(cvPlainText(EMPTY_CV), "");
  assert.throws(() => validateCvDraft({ ...cv, website: "javascript:alert(1)" }), /HTTPS/);
  assert.throws(() => validateCvDraft({ ...cv, email: "wrong" }), /email/);
});

test("CV PDF and DOCX exporters produce actual files with authored sections", async () => {
  const font = name => { const bytes = readFileSync(new URL("../node_modules/pdfjs-dist/standard_fonts/" + name, import.meta.url)); return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); };
  const greek = { ...cv, name: "Μαρία Παπαδοπούλου", languages: "Ελληνικά English" };
  const pdf = createCvPdf(greek, { regularFont: font("LiberationSans-Regular.ttf"), boldFont: font("LiberationSans-Bold.ttf") }).output("arraybuffer");
  const task = getDocument({ data: new Uint8Array(pdf.slice(0)), disableFontFace: true, useSystemFonts: false });
  try { const document = await task.promise; const text = (await (await document.getPage(1)).getTextContent()).items.map(item => item.str || "").join(" "); assert.match(text, /Μαρία Παπαδοπούλου/); assert.match(text, /Ελληνικά English/); } finally { await task.destroy(); }
  assert.throws(() => createCvPdf(cv), /Unicode fonts/);
  assert.match(Buffer.from(pdf).toString("latin1", 0, 8), /^%PDF-/);
  const docx = new Uint8Array(await (await createCvDocx(greek)).arrayBuffer());
  assert.deepEqual([...docx.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
  assert.ok(docx.length > 1000);
  assert.match(new TextDecoder().decode(unzipSync(docx)["word/document.xml"]), /Μαρία Παπαδοπούλου/);
  for (const [template, color] of [["modern", "2563EB"], ["academic", "1E3A5F"]]) {
    const styled = new Uint8Array(await (await createCvDocx({ ...greek, template })).arrayBuffer());
    assert.match(new TextDecoder().decode(unzipSync(styled)["word/document.xml"]), new RegExp(color));
  }
});

test("CV workspace uses owner-bound, versioned canonical Notes and is routed from Careers", () => {
  const page = readFileSync(new URL("../src/pages/CvBuilder.jsx", import.meta.url), "utf8");
  assert.match(page, /Note\.list\("-updated_date", 1000, ownerId\)/);
  assert.match(page, /Note\.create\(payload, ownerId\)/);
  assert.match(page, /Note\.updateIfUnchanged\(selected\.id, payload, selected\.updated_date, ownerId\)/);
  assert.match(page, /window\.setTimeout\(\(\) => \{ void save\(undefined, true\); \}, 1200\)/);
  assert.match(page, /CV autosaved privately with Notes version history/);
  assert.match(page, /draftRef\.current\) === JSON\.stringify\(draftSnapshot\)/);
  assert.match(page, /Note\.delete\(note\.id, ownerId\)/);
  assert.match(page, /Discard unsaved CV edits/);
  assert.match(page, /setBusy\(false\)/);
  assert.match(page, /createCvPdf\(draft, \{ regularFont, boldFont \}\)/);
  assert.match(page, /createCvDocx\(draft\)/);
  assert.match(page, /Object\.entries\(CV_TEMPLATES\)/);
  assert.match(page, /\["template", "CV template", "select"\]/);
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /path="\/cv-builder" element=\{<CvBuilder \/>\}/);
});
